import { Prisma } from "@prisma/client";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  PDFDocument,
  PageSizes,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import * as fontkit from "@pdf-lib/fontkit";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";

export type CommissionStatementData = {
  companyName: string;
  companyAddress: string;
  companyEmail: string;
  companyPhone: string;
  partnerName: string;
  partnerCode: string;
  periodLabel: string;
  generatedAt: Date;
  summary: {
    totalNetEarned: Prisma.Decimal;
    pendingApproval: Prisma.Decimal;
    approvedUnpaid: Prisma.Decimal;
    availableForPayout: Prisma.Decimal;
    totalPaid: Prisma.Decimal;
    totalAdjustments: Prisma.Decimal;
  };
  commissions: {
    commissionCode: string;
    schoolName: string;
    eligibleAmount: Prisma.Decimal;
    rate: Prisma.Decimal;
    commissionAmount: Prisma.Decimal;
    status: string;
    createdAt: Date;
  }[];
  adjustments: {
    commissionCode: string;
    adjustmentType: string;
    adjustmentAmount: Prisma.Decimal;
    reason: string;
    createdAt: Date;
  }[];
  payouts: {
    payoutCode: string;
    amount: Prisma.Decimal;
    paymentMethod: string;
    transactionReference: string;
    paidAt: Date;
  }[];
};

const PAGE_WIDTH = PageSizes.A4[0];
const PAGE_HEIGHT = PageSizes.A4[1];
const MARGIN = 44;
const PRIMARY = rgb(0.145, 0.388, 0.922);
const DARK = rgb(0.059, 0.09, 0.164);
const SECONDARY = rgb(0.35, 0.4, 0.48);
const BORDER = rgb(0.84, 0.87, 0.91);
const MUTED = rgb(0.95, 0.97, 0.99);

function drawCurrency(
  page: PDFPage,
  amount: Prisma.Decimal,
  rightX: number,
  y: number,
  regularFont: PDFFont,
  rupeeFont: PDFFont,
  size: number,
  color = DARK,
) {
  const formatted = formatIndianCurrency(amount, "INR");
  const isNeg = formatted.startsWith("-");
  const clean = isNeg ? formatted.slice(1) : formatted;
  const symbol = "\u20b9";
  const numberPart = clean.startsWith(symbol)
    ? clean.slice(symbol.length)
    : clean;
  const prefix = isNeg ? "-" : "";
  const totalWidth =
    regularFont.widthOfTextAtSize(prefix, size) +
    rupeeFont.widthOfTextAtSize(symbol, size) +
    regularFont.widthOfTextAtSize(numberPart, size);
  let x = rightX - totalWidth;
  if (prefix) {
    page.drawText(prefix, { x, y, font: regularFont, size, color });
    x += regularFont.widthOfTextAtSize(prefix, size);
  }
  page.drawText(symbol, { x, y, font: rupeeFont, size, color });
  x += rupeeFont.widthOfTextAtSize(symbol, size);
  page.drawText(numberPart, { x, y, font: regularFont, size, color });
}

export async function generateCommissionStatementPdf(
  data: CommissionStatementData,
): Promise<Uint8Array> {
  const fontDir = resolve(process.cwd(), "public", "fonts");
  const [regularBytes, rupeeBytes] = await Promise.all([
    readFile(resolve(fontDir, "noto-sans-latin-400-normal.woff2")),
    readFile(resolve(fontDir, "noto-sans-latin-ext-400-normal.woff2")),
  ]);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(regularBytes, { subset: true });
  const rupee = await doc.embedFont(rupeeBytes, { subset: true });

  const pages: PDFPage[] = [];
  let page = doc.addPage(PageSizes.A4);
  pages.push(page);
  let y = PAGE_HEIGHT - MARGIN;

  const dateFmt = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  });

  function newPage() {
    page = doc.addPage(PageSizes.A4);
    pages.push(page);
    y = PAGE_HEIGHT - MARGIN;
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 6,
      width: PAGE_WIDTH,
      height: 6,
      color: PRIMARY,
    });
    y -= 10;
  }

  function ensureSpace(height: number) {
    if (y - height < MARGIN + 24) {
      newPage();
    }
  }

  function sectionHeader(title: string) {
    ensureSpace(28);
    page.drawText(title.toUpperCase(), {
      x: MARGIN,
      y,
      font: regular,
      size: 9,
      color: PRIMARY,
    });
    y -= 7;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.6,
      color: BORDER,
    });
    y -= 14;
  }

  // First page top bar
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 6,
    width: PAGE_WIDTH,
    height: 6,
    color: PRIMARY,
  });

  page.drawText(data.companyName || "ArclivoLabs", {
    x: MARGIN,
    y,
    font: regular,
    size: 18,
    color: PRIMARY,
  });
  page.drawText("COMMISSION STATEMENT", {
    x:
      PAGE_WIDTH -
      MARGIN -
      regular.widthOfTextAtSize("COMMISSION STATEMENT", 12),
    y: y + 2,
    font: regular,
    size: 12,
    color: DARK,
  });
  y -= 18;

  const companyMeta = [
    data.companyAddress,
    data.companyEmail,
    data.companyPhone,
  ]
    .filter(Boolean)
    .join("  |  ");
  if (companyMeta) {
    page.drawText(companyMeta.slice(0, 100), {
      x: MARGIN,
      y,
      font: regular,
      size: 8,
      color: SECONDARY,
    });
    y -= 16;
  }

  page.drawRectangle({
    x: MARGIN,
    y: y - 48,
    width: PAGE_WIDTH - MARGIN * 2,
    height: 52,
    color: MUTED,
  });
  page.drawText(`Sales Partner: ${data.partnerName} (${data.partnerCode})`, {
    x: MARGIN + 10,
    y: y - 16,
    font: regular,
    size: 10,
    color: DARK,
  });
  page.drawText(
    `Statement Period: ${data.periodLabel}   |   Generated: ${dateFmt.format(data.generatedAt)}`,
    {
      x: MARGIN + 10,
      y: y - 34,
      font: regular,
      size: 8.5,
      color: SECONDARY,
    },
  );
  y -= 66;

  sectionHeader("Statement Summary");
  const summaryRows: [string, Prisma.Decimal][] = [
    [
      "Total Net Earned Commission (Approved & Paid)",
      data.summary.totalNetEarned,
    ],
    ["Pending Approval (Not yet withdrawable)", data.summary.pendingApproval],
    ["Commission Adjustments", data.summary.totalAdjustments],
    ["Verified Payouts Paid", data.summary.totalPaid],
    ["Outstanding Approved Unpaid Balance", data.summary.approvedUnpaid],
    ["Available for Payout Request", data.summary.availableForPayout],
  ];
  for (const [label, val] of summaryRows) {
    ensureSpace(16);
    page.drawText(label, {
      x: MARGIN,
      y,
      font: regular,
      size: 9,
      color: SECONDARY,
    });
    drawCurrency(page, val, PAGE_WIDTH - MARGIN, y, regular, rupee, 9.5, DARK);
    y -= 15;
  }
  y -= 10;

  sectionHeader(`Commission Breakdown (${data.commissions.length})`);
  if (!data.commissions.length) {
    ensureSpace(16);
    page.drawText("No commission transactions recorded for this period.", {
      x: MARGIN,
      y,
      font: regular,
      size: 8.5,
      color: SECONDARY,
    });
    y -= 18;
  } else {
    for (const row of data.commissions) {
      ensureSpace(18);
      const label = `${row.commissionCode}  |  ${row.schoolName.slice(0, 28)}  |  ${row.rate.toFixed(1)}%  |  ${row.status.replaceAll("_", " ")}`;
      page.drawText(label, {
        x: MARGIN,
        y,
        font: regular,
        size: 8,
        color: DARK,
      });
      drawCurrency(
        page,
        row.commissionAmount,
        PAGE_WIDTH - MARGIN,
        y,
        regular,
        rupee,
        8.5,
        DARK,
      );
      y -= 14;
    }
    y -= 6;
  }

  if (data.adjustments.length) {
    sectionHeader(`Adjustments (${data.adjustments.length})`);
    for (const adj of data.adjustments) {
      ensureSpace(18);
      const label = `${adj.commissionCode}  |  ${adj.adjustmentType.replaceAll("_", " ")}  |  ${dateFmt.format(adj.createdAt)}`;
      page.drawText(label, {
        x: MARGIN,
        y,
        font: regular,
        size: 8,
        color: SECONDARY,
      });
      drawCurrency(
        page,
        adj.adjustmentAmount,
        PAGE_WIDTH - MARGIN,
        y,
        regular,
        rupee,
        8.5,
        DARK,
      );
      y -= 14;
    }
    y -= 6;
  }

  sectionHeader(`Verified Payouts (${data.payouts.length})`);
  if (!data.payouts.length) {
    ensureSpace(16);
    page.drawText("No verified payouts recorded for this period.", {
      x: MARGIN,
      y,
      font: regular,
      size: 8.5,
      color: SECONDARY,
    });
    y -= 18;
  } else {
    for (const p of data.payouts) {
      ensureSpace(18);
      const label = `${p.payoutCode}  |  ${p.paymentMethod.replaceAll("_", " ")}  |  Ref: ${p.transactionReference}  |  ${dateFmt.format(p.paidAt)}`;
      page.drawText(label.slice(0, 78), {
        x: MARGIN,
        y,
        font: regular,
        size: 8,
        color: DARK,
      });
      drawCurrency(
        page,
        p.amount,
        PAGE_WIDTH - MARGIN,
        y,
        regular,
        rupee,
        8.5,
        DARK,
      );
      y -= 14;
    }
  }

  ensureSpace(34);
  y -= 8;
  page.drawText(
    "Note: This statement summarizes partner commission records and verified payouts. It is not a statutory tax certificate or GST invoice.",
    { x: MARGIN, y, font: regular, size: 7.5, color: SECONDARY },
  );

  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN, y: 28 },
      end: { x: PAGE_WIDTH - MARGIN, y: 28 },
      thickness: 0.4,
      color: BORDER,
    });
    p.drawText(`ArclivoLabs Sales Partner Statement · ${data.partnerCode}`, {
      x: MARGIN,
      y: 16,
      font: regular,
      size: 7,
      color: SECONDARY,
    });
    const pg = `Page ${idx + 1} of ${pages.length}`;
    p.drawText(pg, {
      x: PAGE_WIDTH - MARGIN - regular.widthOfTextAtSize(pg, 7),
      y: 16,
      font: regular,
      size: 7,
      color: SECONDARY,
    });
  });

  return doc.save({ useObjectStreams: false });
}
