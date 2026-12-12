import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { argon2id, hash, verify } from "argon2";
import { db } from "../../src/lib/db";
import { leadFormSchema } from "../../src/features/leads/lead.validation";
import { schoolRegistrationDetailsSchema } from "../../src/features/registrations/registration.validation";
import {
  createPartnerLead,
  updatePartnerLeadStatus,
} from "../../src/features/leads/services/lead.mutation.service";
import { logPartnerCallResult } from "../../src/features/calling/services/call.service";
import { createPartnerFollowUp } from "../../src/features/follow-ups/services/follow-up.service";
import {
  completePartnerDemo,
  createPartnerDemo,
} from "../../src/features/demos/demo.service";
import {
  calculatePricingForPartner,
  createPricingPlan,
  saveQuotationSettings,
  setPricingPlanActive,
} from "../../src/features/pricing/pricing.service";
import {
  createPartnerQuotationDraft,
  issuePartnerQuotation,
  reportQuotationAcceptance,
  reviewQuotationAsAdmin,
} from "../../src/features/pricing/quotation.service";
import {
  createPartnerRegistrationLink,
  reviewSchoolRegistration,
  submitSchoolRegistration,
} from "../../src/features/registrations/registration.service";
import {
  reportPartnerPayment,
  reviewClientPayment,
  reverseVerifiedPayment,
} from "../../src/features/payment-verification/payment.service";
import {
  activateSchoolClient,
  convertApprovedRegistration,
  recordManualProvisioning,
} from "../../src/features/clients/client.service";
import {
  generateCommissionForPaymentInTx,
  getPartnerEarningsSummary,
  initializeSuggestedCommissionRules,
  reconcileCommissions,
  reviewCommissionTransaction,
} from "../../src/features/commissions/commission.service";
import {
  createPartnerPayoutRequest,
  recordPayoutTransfer,
  revealPayoutAccountForAdmin,
  reviewPartnerPayoutAccount,
  reviewPayoutRequest,
  savePartnerPayoutAccount,
} from "../../src/features/payouts/payout.service";
import {
  processQueuedAutomationJobs,
  runScheduledAutomationSweep,
} from "../../src/features/automation/automation.service";
import { getAdminDashboardData } from "../../src/features/dashboard/services/admin-dashboard.service";
import { ensurePartnerReferralLink } from "../../src/features/referrals/services/referral.service";

const RUN_TAG = Date.now().toString().slice(-6);

test("Complete 23-step School ERP Partner Portal end-to-end financial & operational workflow", async (t) => {
  // Verify DB readiness
  await db.$queryRaw`SELECT 1`;

  // 1. Admin & initial setup
  const adminEmail =
    process.env.ADMIN_EMAIL || `e2e-admin-${RUN_TAG}@arclivo.test`;
  const adminUser = await db.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      fullName: "E2E Admin",
      passwordHash: await hash("AdminTestPass#2026!", { type: argon2id }),
      role: "ADMIN",
      status: "ACTIVE",
    },
    update: {},
    select: { id: true, email: true },
  });

  await initializeSuggestedCommissionRules(adminUser.id);
  await saveQuotationSettings(
    {
      companyName: "ArclivoLabs Test Corp",
      companyAddress: "Bengaluru, KA",
      companyPhone: "+91 9876500001",
      companyEmail: "sales@arclivo.test",
      companyWebsite: "https://sales.arclivolabs.com",
      gstin: "",
      terms: "Standard E2E test commercial terms.",
      defaultValidityDays: 15,
      shareLinkValidityDays: 15,
      taxLabel: "GST",
      taxRate: "0.00",
      partnerDiscountsAllowed: false,
      maxPartnerDiscountPercent: "0.00",
      partnerDiscountApprovalPercent: "0.00",
    },
    adminUser.id,
  );

  // Clean pricing plan for deterministic arithmetic: ₹25/student/month x 12 months x 100 students = ₹30,000/yr
  const plan = await createPricingPlan(
    {
      planCode: `E2E_PLAN_${RUN_TAG}`,
      name: `E2E Campus Pro ${RUN_TAG}`,
      description: "Full School ERP test package",
      pricingType: "PER_STUDENT",
      billingCycleOptions: ["ANNUAL"],
      pricePerStudent: "25.00",
      flatSubscriptionPrice: undefined,
      minimumSubscriptionAmount: undefined,
      setupFee: "0.00",
      monthlyDiscount: "0.00",
      annualDiscount: "0.00",
      effectiveFrom: "2026-01-01",
      features: ["Admissions", "Fee Receipts", "Attendance"],
      sortOrder: 1,
    },
    adminUser.id,
  );
  await setPricingPlanActive(plan.id, true, adminUser.id);

  // Steps 1-3: Admin invites Partner A & Partner A accepts invitation + creates Partner B
  const rawInviteToken = randomBytes(32).toString("base64url");
  const inviteHash = createHash("sha256").update(rawInviteToken).digest("hex");
  const partnerAEmail = `partner-a-${RUN_TAG}@arclivo.test`;
  const partnerAPassword = "PartnerAPassword#2026";

  await db.partnerInvitation.create({
    data: {
      email: partnerAEmail,
      tokenHash: inviteHash,
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
      invitedBy: adminUser.id,
    },
  });

  // Simulate atomic acceptance of single-use invite token
  const partnerA = await db.$transaction(async (tx) => {
    const claimed = await tx.partnerInvitation.updateMany({
      where: { tokenHash: inviteHash, usedAt: null },
      data: { usedAt: new Date() },
    });
    assert.equal(claimed.count, 1);
    const u = await tx.user.create({
      data: {
        email: partnerAEmail,
        fullName: "E2E Partner Alpha",
        phone: "+919811100001",
        passwordHash: await hash(partnerAPassword, { type: argon2id }),
        role: "SALES_PARTNER",
        status: "ACTIVE",
      },
      select: { id: true, passwordHash: true },
    });
    const sp = await tx.salesPartner.create({
      data: {
        userId: u.id,
        partnerCode: `ARC-${RUN_TAG}`,
      },
      select: { id: true, userId: true, partnerCode: true },
    });
    await ensurePartnerReferralLink(tx, sp.id);
    return { ...sp, passwordHash: u.passwordHash };
  });

  // Verify credential hash check (Partner login)
  assert.equal(await verify(partnerA.passwordHash, partnerAPassword), true);

  // Create Partner B for cross-partner isolation verification
  const partnerB = await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email: `partner-b-${RUN_TAG}@arclivo.test`,
        fullName: "E2E Partner Beta",
        passwordHash: await hash("PartnerBPassword#2026", { type: argon2id }),
        role: "SALES_PARTNER",
        status: "ACTIVE",
      },
      select: { id: true },
    });
    return tx.salesPartner.create({
      data: { userId: u.id, partnerCode: `ARB-${RUN_TAG}` },
      select: { id: true, userId: true },
    });
  });

  // Steps 4-5: Create School Lead & verify Duplicate Protection
  const uniquePhone = `9822${RUN_TAG}`;
  const schoolName = `Sunrise Academy ${RUN_TAG}`;
  const leadRes = await createPartnerLead(
    leadFormSchema.parse({
      schoolName,
      primaryPhone: uniquePhone,
      alternatePhone: "",
      city: "Bengaluru",
      district: "",
      state: "",
      address: "",
      pinCode: "",
      website: "",
      schoolType: "",
      udiseCode: "",
      contactPersonName: "Dr. Rao",
      contactPersonRole: "Principal",
      email: `principal-${RUN_TAG}@sunrise.edu.in`,
      studentCount: "100",
      existingSoftware: "",
      requirements: "",
      notes: "",
      priority: "HIGH",
    }),
    partnerA.userId,
    partnerA.id,
    false,
  );
  assert.equal(leadRes.kind, "success");
  const leadId = leadRes.leadId;

  // Duplicate check by another partner
  const dupRes = await createPartnerLead(
    leadFormSchema.parse({
      schoolName,
      primaryPhone: uniquePhone,
      alternatePhone: "",
      city: "Bengaluru",
      district: "",
      state: "",
      address: "",
      pinCode: "",
      website: "",
      schoolType: "",
      udiseCode: "",
      contactPersonName: "",
      contactPersonRole: "",
      email: "",
      studentCount: "",
      existingSoftware: "",
      requirements: "",
      notes: "",
      priority: "MEDIUM",
    }),
    partnerB.userId,
    partnerB.id,
    false,
  );
  assert.notEqual(dupRes.kind, "success");

  // Isolation check: Partner B cannot mutate Partner A's lead
  const leadRow = await db.schoolLead.findUniqueOrThrow({
    where: { id: leadId },
    select: { updatedAt: true },
  });
  const isoRes = await updatePartnerLeadStatus(
    leadId,
    "CONTACTED",
    leadRow.updatedAt,
    partnerB.userId,
    partnerB.id,
  );
  assert.equal(isoRes.kind, "not_found");

  // Steps 6-7: Record call result & schedule follow-up
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const callRes = await logPartnerCallResult(
    {
      leadId,
      outcome: "INTERESTED",
      callDirection: "OUTBOUND",
      contactNumber: "primary",
      notes: "Spoke with principal; keen on demo.",
      scheduleFollowUp: false,
      followUpType: "CALL",
      confirmNotInterested: false,
      markDoNotContact: false,
      idempotencyKey: randomUUID(),
    },
    partnerA.userId,
    partnerA.id,
  );
  assert.equal(callRes.kind, "success");

  const fuRes = await createPartnerFollowUp(
    {
      leadId,
      title: "Demo confirmation call",
      followUpType: "CALL",
      scheduledDate: tomorrow,
      scheduledTime: "10:30",
      notes: "Confirm attendees",
      idempotencyKey: randomUUID(),
    },
    partnerA.userId,
    partnerA.id,
  );
  assert.equal(fuRes.kind, "success");

  // Steps 8-9: Schedule demonstration & complete it
  const demoRes = await createPartnerDemo(
    {
      leadId,
      demoType: "ONLINE_MEETING",
      scheduledDate: tomorrow,
      scheduledTime: "15:00",
      durationMinutes: 30,
      contactPerson: "Dr. Rao",
      meetingLocation: undefined,
      meetingUrl: "https://meet.arclivolabs.com/e2e-demo",
      notes: "Full walkthrough",
      idempotencyKey: randomUUID(),
    },
    partnerA.userId,
    partnerA.id,
  );
  assert.equal(demoRes.kind, "success");

  const bookingRow = await db.demoBooking.findUniqueOrThrow({
    where: { id: demoRes.bookingId },
    select: { updatedAt: true },
  });
  const completeRes = await completePartnerDemo(
    {
      bookingId: demoRes.bookingId,
      expectedUpdatedAt: bookingRow.updatedAt.toISOString(),
      outcome: "PRICING_REQUESTED",
      confirmNotInterested: false,
      notes: "Requested quotation for 300 students",
      scheduleFollowUp: false,
      followUpType: "PRICING_DISCUSSION",
      followUpNotes: undefined,
    },
    partnerA.userId,
    partnerA.id,
  );
  assert.equal(completeRes.kind, "success");

  // Steps 10-11: Calculate subscription pricing & generate quotation -> accept
  const calc = await calculatePricingForPartner(
    {
      planId: plan.id,
      studentCount: 100,
      billingCycle: "ANNUAL",
      addonIds: [],
      partnerDiscountPercent: "0",
    },
    partnerA.id,
  );
  assert.equal(calc.kind, "success");
  assert.equal(calc.calculation.totalAmount.toFixed(2), "30000.00");

  const quoteDraft = await createPartnerQuotationDraft(
    {
      leadId,
      planId: plan.id,
      studentCount: 100,
      billingCycle: "ANNUAL",
      addonIds: [],
      partnerDiscountPercent: "0",
      idempotencyKey: randomUUID(),
      scheduleFollowUp: false,
      followUpType: "PRICING_DISCUSSION",
    },
    partnerA.userId,
    partnerA.id,
  );
  assert.equal(quoteDraft.kind, "success");

  const issued = await issuePartnerQuotation(
    leadId,
    quoteDraft.quotationId,
    partnerA.id,
    partnerA.userId,
  );
  assert.equal(issued.kind, "success");

  const reportedAccept = await reportQuotationAcceptance(
    quoteDraft.quotationId,
    "Principal signed annual approval.",
    partnerA.id,
    partnerA.userId,
  );
  assert.equal(reportedAccept.kind, "success");

  const verifiedAccept = await reviewQuotationAsAdmin(
    quoteDraft.quotationId,
    "VERIFY_ACCEPTANCE",
    "Signed confirmation verified by admin",
    adminUser.id,
  );
  assert.equal(verifiedAccept.kind, "success");

  // Steps 12: School submits registration via single-use expiring registration link
  const regLink = await createPartnerRegistrationLink(
    leadId,
    quoteDraft.quotationId,
    partnerA.id,
    partnerA.userId,
  );
  assert.equal(regLink.kind, "success");
  const regToken = decodeURIComponent(
    regLink.url.split("/school/register/")[1],
  );

  const submittedReg = await submitSchoolRegistration(
    regToken,
    schoolRegistrationDetailsSchema.parse({
      schoolName,
      contactPersonName: "Dr. Rao",
      primaryPhone: uniquePhone,
      email: `principal-${RUN_TAG}@sunrise.edu.in`,
      city: "Bengaluru",
      state: "Karnataka",
      studentCount: 100,
      privacyAcknowledged: true,
      marketingConsent: false,
    }),
  );
  assert.equal(submittedReg.kind, "success");

  const reviewedReg = await reviewSchoolRegistration(
    regLink.registrationId,
    "APPROVE",
    "Approved for subscription",
    true,
    "10000.00",
    adminUser.id,
  );
  assert.equal(reviewedReg.kind, "success");

  // Steps 13-16: Report partial payment ₹15,000 + verify + convert client + onboarding + second installment ₹15,000
  const todayStr = new Date().toISOString().slice(0, 10);
  const pay1Report = await reportPartnerPayment(
    {
      registrationId: regLink.registrationId,
      amount: "15000.00",
      paymentMethod: "BANK_TRANSFER",
      transactionReference: `UTR1-${RUN_TAG}`,
      paymentDate: todayStr,
      note: "First 50% installment",
      idempotencyKey: randomUUID(),
    },
    partnerA.id,
    partnerA.userId,
  );
  assert.equal(pay1Report.kind, "success");

  const pay1Verify = await reviewClientPayment(
    pay1Report.id,
    "VERIFY",
    "Cleared in ArclivoLabs bank account",
    true,
    adminUser.id,
  );
  assert.equal(pay1Verify.kind, "success");

  // Step 15-16: Approve client conversion (subscription + onboarding + commission on pay1)
  const conversion = await convertApprovedRegistration(
    regLink.registrationId,
    adminUser.id,
  );
  assert.equal(conversion.kind, "success");

  const prov = await recordManualProvisioning(
    conversion.clientId,
    {
      externalSchoolId: `ERP-${RUN_TAG}`,
      schoolPortalUrl: `https://erp-${RUN_TAG}.arclivolabs.com`,
    },
    adminUser.id,
  );
  assert.equal(prov.kind, "success");

  // Mark remaining onboarding tasks complete & activate
  await db.onboardingTask.updateMany({
    where: { onboarding: { clientId: conversion.clientId } },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  const act = await activateSchoolClient(conversion.clientId, adminUser.id);
  assert.equal(act.kind, "success");

  // Second installment ₹15,000
  const pay2Report = await reportPartnerPayment(
    {
      registrationId: regLink.registrationId,
      amount: "15000.00",
      paymentMethod: "UPI",
      transactionReference: `UTR2-${RUN_TAG}`,
      paymentDate: todayStr,
      note: "Remaining 50% installment",
      idempotencyKey: randomUUID(),
    },
    partnerA.id,
    partnerA.userId,
  );
  assert.equal(pay2Report.kind, "success");
  const pay2Verify = await reviewClientPayment(
    pay2Report.id,
    "VERIFY",
    "Remaining installment verified",
    true,
    adminUser.id,
  );
  assert.equal(pay2Verify.kind, "success");

  // Step 17: Verify both commissions generated (30% of ₹15,000 = ₹4,500 each = ₹9,000 total) & idempotency guard
  const dupAttempt = await db.$transaction((tx) =>
    generateCommissionForPaymentInTx(tx, pay1Report.id, adminUser.id),
  );
  assert.equal(dupAttempt.kind, "already_exists");
  const recReport = await reconcileCommissions(adminUser.id);
  assert.equal(recReport.errors, 0);

  const partnerComms = await db.commissionTransaction.findMany({
    where: { partnerId: partnerA.id },
    orderBy: { createdAt: "asc" },
  });
  assert.equal(partnerComms.length, 2);
  assert.equal(partnerComms[0].commissionAmount.toFixed(2), "4500.00");
  assert.equal(partnerComms[1].commissionAmount.toFixed(2), "4500.00");

  // Step 18: Admin approves both commissions
  for (const comm of partnerComms) {
    const rev = await reviewCommissionTransaction(
      comm.id,
      "APPROVE",
      "Verified commission E2E",
      adminUser.id,
    );
    assert.equal(rev.kind, "success");
  }

  // Step 19-20: Partner encrypts payout bank account, admin verifies + reveals audited bank details, concurrency-safe payout request & manual transfer
  const accSaved = await savePartnerPayoutAccount(
    {
      accountHolderName: "E2E Partner Alpha",
      bankName: "State Bank of India",
      accountNumber: "309876543210",
      ifscCode: "SBIN0001234",
      upiId: "alpha@sbi",
      currentPassword: partnerAPassword,
    },
    partnerA.id,
    partnerA.userId,
  );
  assert.equal(accSaved.kind, "success");

  const accVerify = await reviewPartnerPayoutAccount(
    accSaved.accountId,
    "VERIFY",
    "Bank IFSC verified",
    adminUser.id,
  );
  assert.equal(accVerify.kind, "success");

  const revealed = await revealPayoutAccountForAdmin(
    accSaved.accountId,
    adminUser.id,
  );
  assert.equal(revealed.kind, "success");
  assert.equal(revealed.accountNumber, "309876543210");

  // Concurrent double-withdrawal attempt for ₹6,000 each when ₹9,000 is available:
  // ONLY ONE can succeed, the second MUST return insufficient_balance!
  const [reqA, reqB] = await Promise.all([
    createPartnerPayoutRequest(
      {
        payoutAccountId: accSaved.accountId,
        requestedAmount: "6000.00",
        idempotencyKey: randomUUID(),
      },
      partnerA.id,
      partnerA.userId,
    ),
    createPartnerPayoutRequest(
      {
        payoutAccountId: accSaved.accountId,
        requestedAmount: "6000.00",
        idempotencyKey: randomUUID(),
      },
      partnerA.id,
      partnerA.userId,
    ),
  ]);
  const succeededPayout = [reqA, reqB].find((r) => r.kind === "success");
  const rejectedPayout = [reqA, reqB].find(
    (r) => r.kind === "insufficient_balance",
  );
  assert.ok(succeededPayout && succeededPayout.kind === "success");
  assert.ok(rejectedPayout);

  const approvePayout = await reviewPayoutRequest(
    succeededPayout.payoutId,
    "APPROVED",
    "Approved for NEFT payout",
    adminUser.id,
  );
  assert.equal(approvePayout.kind, "success");

  const transferRecorded = await recordPayoutTransfer(
    {
      payoutRequestId: succeededPayout.payoutId,
      paymentMethod: "NEFT",
      transactionReference: `NEFT-E2E-${RUN_TAG}`,
      paidAt: new Date(todayStr),
      notes: "Paid via manual bank transfer",
    },
    adminUser.id,
  );
  assert.equal(transferRecorded.kind, "success");

  // Step 21: Verify balances updated accurately (₹9,000 earned, ₹6,000 paid, ₹3,000 available)
  const summaryAfterPay = await getPartnerEarningsSummary(partnerA.id);
  assert.equal(summaryAfterPay.totalNetEarned.toFixed(2), "9000.00");
  assert.equal(summaryAfterPay.totalPaid.toFixed(2), "6000.00");
  assert.equal(summaryAfterPay.availableForPayout.toFixed(2), "3000.00");

  // Step 21b: Verify payment reversal creates auditable commission adjustment & reduces available balance
  const revOutcome = await reverseVerifiedPayment(
    pay2Report.id,
    "Test cheque bounce reversal",
    adminUser.id,
  );
  assert.equal(revOutcome.kind, "success");

  const summaryAfterRefund = await getPartnerEarningsSummary(partnerA.id);
  // Original pay2 commission was ₹4,500 reversed -> net earned drops from 9000 -> 4500, and paid was 6000 -> recoverable deficit 1500, available = 0
  assert.equal(summaryAfterRefund.totalNetEarned.toFixed(2), "4500.00");
  assert.equal(summaryAfterRefund.recoverableDeficit.toFixed(2), "1500.00");
  assert.equal(summaryAfterRefund.availableForPayout.toFixed(2), "0.00");

  // Step 22-23: Verify notifications generated & automation worker sweep + dashboard aggregations work
  const sweep = await runScheduledAutomationSweep(adminUser.id);
  assert.ok(sweep);
  await processQueuedAutomationJobs(`e2e-worker-${RUN_TAG}`, 30);

  const partnerNotifs = await db.notification.findMany({
    where: { recipientUserId: partnerA.userId },
  });
  assert.ok(partnerNotifs.length > 0);

  const adminDash = await getAdminDashboardData("30d");
  assert.ok(Number(adminDash.kpis.collectedRevenue) >= 15000);
  assert.ok(adminDash.kpis.convertedSchools >= 1);

  t.diagnostic(
    `Verified full 23-step E2E workflow cleanly (${partnerNotifs.length} partner notifications generated, revenue ${adminDash.kpis.collectedRevenue}).`,
  );
});
