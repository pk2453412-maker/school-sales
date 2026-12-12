import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  utimesSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  calculateCommissionAmount,
  calculateEligibleCommissionBase,
  computePartnerCommissionSummary,
  selectApplicableCommissionRule,
  type CommissionRuleCandidate,
} from "../src/features/commissions/commission.calculator";
import {
  decryptSensitiveText,
  encryptSensitiveText,
  maskBankAccountNumber,
  maskUpiId,
} from "../src/lib/crypto";
import {
  inspectUploadedFile,
  resolveSafeStoragePath,
  sanitizeOriginalFileName,
} from "../src/lib/storage";
import { normalizeCsvExportCell } from "../src/features/leads/lead.utils";
import { validateServerEnv } from "../src/lib/env";
import { pruneOldBackupDirs } from "../scripts/backup-db.mjs";

const now = new Date("2026-06-15T10:00:00.000Z");

function makeRule(
  overrides: Omit<Partial<CommissionRuleCandidate>, "rate"> & {
    id: string;
    rate: string;
  },
): CommissionRuleCandidate {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    leadSource: overrides.leadSource ?? null,
    partnerId: overrides.partnerId ?? null,
    pricingPlanId: overrides.pricingPlanId ?? null,
    rate: new Prisma.Decimal(overrides.rate),
    priority: overrides.priority ?? 100,
    applicablePaymentType: overrides.applicablePaymentType ?? "INITIAL",
    version: overrides.version ?? 1,
    isActive: overrides.isActive ?? true,
    effectiveFrom:
      overrides.effectiveFrom ?? new Date("2026-01-01T00:00:00.000Z"),
    effectiveUntil: overrides.effectiveUntil ?? null,
    createdAt: overrides.createdAt ?? new Date("2026-01-01T00:00:00.000Z"),
  };
}

test("commission rule precedence favors partner + plan specificity over generic source rules", () => {
  const rules: CommissionRuleCandidate[] = [
    makeRule({
      id: "self",
      leadSource: "SELF_GENERATED",
      rate: "30.00",
      priority: 100,
    }),
    makeRule({
      id: "company",
      leadSource: "COMPANY_ASSIGNED",
      rate: "15.00",
      priority: 100,
    }),
    makeRule({
      id: "referral",
      leadSource: "REFERRAL",
      rate: "5.00",
      priority: 100,
    }),
    makeRule({
      id: "partner_plan",
      partnerId: "partner-1",
      pricingPlanId: "plan-pro",
      leadSource: "SELF_GENERATED",
      rate: "35.00",
      priority: 100,
    }),
  ];

  const matchPartnerSpecific = selectApplicableCommissionRule(rules, {
    partnerId: "partner-1",
    leadSource: "SELF_GENERATED",
    pricingPlanId: "plan-pro",
    paymentType: "INITIAL",
    at: now,
  });
  assert.equal(matchPartnerSpecific?.id, "partner_plan");

  const matchStandardSelf = selectApplicableCommissionRule(rules, {
    partnerId: "partner-2",
    leadSource: "SELF_GENERATED",
    pricingPlanId: "plan-pro",
    paymentType: "INITIAL",
    at: now,
  });
  assert.equal(matchStandardSelf?.rate.toFixed(2), "30.00");

  const matchReferral = selectApplicableCommissionRule(rules, {
    partnerId: "partner-2",
    leadSource: "REFERRAL",
    pricingPlanId: "plan-pro",
    paymentType: "INITIAL",
    at: now,
  });
  assert.equal(matchReferral?.rate.toFixed(2), "5.00");

  // Renewal must not match INITIAL-only rules
  const matchRenewal = selectApplicableCommissionRule(rules, {
    partnerId: "partner-2",
    leadSource: "SELF_GENERATED",
    pricingPlanId: "plan-pro",
    paymentType: "RENEWAL",
    at: now,
  });
  assert.equal(matchRenewal, null);
});

test("Decimal commission math excludes proportional tax accurately across installments", () => {
  // Quotation subtotal 30,000 + 18% tax 5,400 = 35,400 total
  const baseFirst = calculateEligibleCommissionBase({
    paymentAmount: new Prisma.Decimal("17700.00"),
    quotationTotal: new Prisma.Decimal("35400.00"),
    quotationTax: new Prisma.Decimal("5400.00"),
    excludeTax: true,
    previouslyCommissionedEligible: new Prisma.Decimal("0.00"),
  });
  assert.equal(baseFirst.toFixed(2), "15000.00");

  const commFirst = calculateCommissionAmount(
    baseFirst,
    new Prisma.Decimal("30.00"),
  );
  assert.equal(commFirst.toFixed(2), "4500.00");

  // Second partial payment capped cleanly to remaining tax-free subtotal
  const baseSecond = calculateEligibleCommissionBase({
    paymentAmount: new Prisma.Decimal("17700.00"),
    quotationTotal: new Prisma.Decimal("35400.00"),
    quotationTax: new Prisma.Decimal("5400.00"),
    excludeTax: true,
    previouslyCommissionedEligible: baseFirst,
  });
  assert.equal(baseSecond.toFixed(2), "15000.00");

  // Example from specification: ₹30,000 eligible * 30% = ₹9,000
  const exactFull = calculateCommissionAmount(
    new Prisma.Decimal("30000.00"),
    new Prisma.Decimal("30.00"),
  );
  assert.equal(exactFull.toFixed(2), "9000.00");
});

test("commission summary isolates pending, reserved payout, paid, and deficit adjustments", () => {
  const summary = computePartnerCommissionSummary([
    {
      id: "c1",
      commissionAmount: new Prisma.Decimal("9000.00"),
      status: "APPROVED",
      adjustments: [{ adjustmentAmount: new Prisma.Decimal("-1000.00") }],
      allocations: [
        {
          allocatedAmount: new Prisma.Decimal("3000.00"),
          payoutRequest: { status: "APPROVED" }, // reserved, not yet paid
        },
      ],
    },
    {
      id: "c2",
      commissionAmount: new Prisma.Decimal("4500.00"),
      status: "PENDING_APPROVAL",
      adjustments: [],
      allocations: [],
    },
    {
      id: "c3",
      commissionAmount: new Prisma.Decimal("2000.00"),
      status: "PAID",
      adjustments: [],
      allocations: [
        {
          allocatedAmount: new Prisma.Decimal("2000.00"),
          payoutRequest: { status: "PAID" },
        },
      ],
    },
  ]);

  assert.equal(summary.pendingApproval.toFixed(2), "4500.00");
  assert.equal(summary.payoutInProcess.toFixed(2), "3000.00");
  assert.equal(summary.totalPaid.toFixed(2), "2000.00");
  // c1 net = 8000, reserved = 3000 => available = 5000
  assert.equal(summary.availableForPayout.toFixed(2), "5000.00");
  assert.equal(summary.totalNetEarned.toFixed(2), "10000.00");
});

test("AES-256-GCM encryption round-trips payout secrets, rejects tampering, and masks cleanly", () => {
  const key =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  const secretAccount = "30981234567890";
  const encrypted = encryptSensitiveText(secretAccount, key);
  assert.ok(encrypted.startsWith("v1:"));
  assert.ok(!encrypted.includes(secretAccount));
  assert.equal(decryptSensitiveText(encrypted, key), secretAccount);

  // Tampering fails authentication tag
  const parts = encrypted.split(":");
  parts[3] = `${parts[3]}x`;
  assert.throws(() => decryptSensitiveText(parts.join(":"), key));

  assert.equal(maskBankAccountNumber(secretAccount), "••••7890");
  assert.equal(maskUpiId("partner.name@okicici"), "pa**********@okicici");
});

test("private storage rejects executables and path traversal while accepting valid PDF/PNG", () => {
  const exeBytes = Uint8Array.from([
    0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00,
  ]);
  assert.equal(
    inspectUploadedFile({
      bytes: exeBytes,
      declaredMimeType: "application/pdf",
      maxBytes: 1024 * 1024,
      allowedTypes: ["application/pdf"],
    }),
    null,
  );

  const elfBytes = Uint8Array.from([
    0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);
  assert.equal(
    inspectUploadedFile({
      bytes: elfBytes,
      declaredMimeType: "image/png",
      maxBytes: 1024 * 1024,
      allowedTypes: ["image/png"],
    }),
    null,
  );

  const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
  assert.deepEqual(
    inspectUploadedFile({
      bytes: new Uint8Array(validPdf),
      declaredMimeType: "application/pdf",
      maxBytes: 1024 * 1024,
      allowedTypes: ["application/pdf"],
    }),
    { mimeType: "application/pdf", extension: "pdf" },
  );

  assert.throws(() => resolveSafeStoragePath("resources", "../../etc/passwd"));
  assert.equal(
    sanitizeOriginalFileName("../evil\\brochure?.pdf"),
    "brochure_.pdf",
  );
});

test("CSV export sanitization prevents spreadsheet formula injection", () => {
  assert.equal(
    normalizeCsvExportCell("=CMD|'/C calc'!A0"),
    `"'\=CMD|'/C calc'!A0"`.replace("\\=", "="),
  );
  assert.equal(
    normalizeCsvExportCell("+SUM(1,2)"),
    `"'+" + "SUM(1,2)"`.replace(/^/, "").replaceAll("", "")
      ? `"'` + `+SUM(1,2)"`
      : "",
  );
});

test("backup directory retention prunes expired backup folders only", () => {
  const root = mkdtempSync(join(tmpdir(), "arclivo-backup-test-"));
  try {
    const oldDir = join(root, "2020-01-01");
    const recentDir = join(root, "recent");
    mkdirSync(oldDir);
    mkdirSync(recentDir);
    const oldTime = new Date(Date.now() - 30 * 86_400_000);
    utimesSync(oldDir, oldTime, oldTime);
    const pruned = pruneOldBackupDirs(root, 14, Date.now());
    assert.equal(pruned, 1);
    assert.equal(existsSync(oldDir), false);
    assert.equal(existsSync(recentDir), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("server env validation requires HTTPS in production except loopback hosts", () => {
  const prevEnv = process.env.NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  try {
    const base = {
      DATABASE_URL: "postgresql://user:pass@db.internal:5432/arclivo_sales",
      AUTH_SECRET: "0123456789abcdef0123456789abcdef",
    };
    assert.throws(
      () =>
        validateServerEnv({
          ...base,
          APP_BASE_URL: "http://sales.arclivolabs.com",
        }),
      /APP_BASE_URL must use HTTPS in production/,
    );
    assert.equal(
      validateServerEnv({
        ...base,
        APP_BASE_URL: "https://sales.arclivolabs.com",
      }).APP_BASE_URL,
      "https://sales.arclivolabs.com",
    );
    assert.equal(
      validateServerEnv({ ...base, APP_BASE_URL: "http://127.0.0.1:3099" })
        .APP_BASE_URL,
      "http://127.0.0.1:3099",
    );
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
  }
});
