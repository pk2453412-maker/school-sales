import "server-only";

import type { BillingCycle, Prisma } from "@prisma/client";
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

type QuotationPdfData = {
  quotationNumber: string;
  schoolNameSnapshot: string;
  schoolAddressSnapshot: string | null;
  schoolContactSnapshot: string | null;
  studentCount: number;
  billingCycle: BillingCycle;
  currency: string;
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  setupFee: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  issuedAt: Date | null;
  validUntil: Date;
  termsSnapshot: string;
  companyDetailsSnapshot: Prisma.JsonValue;
  partner: {
    partnerCode: string;
    user: { fullName: string };
  };
  items: {
    itemName: string;
    description: string | null;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    amount: Prisma.Decimal;
    itemType: string;
  }[];
  pricingPlanVersion: {
    version: number;
    plan: { name: string };
    features: {
      featureName: string;
      description: string | null;
      isIncluded: boolean;
    }[];
  };
};

const PAGE_WIDTH = PageSizes.A4[0];
const PAGE_HEIGHT = PageSizes.A4[1];
const MARGIN = 48;
const PRIMARY = rgb(0.145, 0.388, 0.922);
const DARK = rgb(0.059, 0.09, 0.164);
const SECONDARY = rgb(0.31, 0.36, 0.43);
const MUTED = rgb(0.94, 0.96, 0.98);
const BORDER = rgb(0.84, 0.87, 0.91);
const RED = rgb(0.68, 0.16, 0.16);

function companySnapshot(value: Prisma.JsonValue) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Quotation company snapshot is invalid.");
  }
  const jsonObject = value as Prisma.JsonObject;
  function getString(key: string) {
    const field = jsonObject[key];
    if (typeof field !== "string") {
      throw new Error("Quotation company snapshot is incomplete.");
    }
    return field;
  }
  return {
    companyName: getString("companyName"),
    companyAddress: getString("companyAddress"),
    companyPhone: getString("companyPhone"),
    companyEmail: getString("companyEmail"),
    companyWebsite: getString("companyWebsite"),
    gstin: getString("gstin"),
    salesPartnerName: getString("salesPartnerName"),
    salesPartnerCode: getString("salesPartnerCode"),
  };
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
) {
  const result: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) result.push(line);
      line = "";
      let chunk = "";
      for (const character of word) {
        const next = chunk + character;
        if (chunk && font.widthOfTextAtSize(next, fontSize) > maxWidth) {
          result.push(chunk);
          chunk = character;
        } else {
          chunk = next;
        }
      }
      line = chunk;
    }
    if (line) result.push(line);
  }
  return result;
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  color = DARK,
) {
  page.drawText(text, { x, y, font, size, color });
}

function drawWrapped(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: PDFFont,
  size: number,
  color = SECONDARY,
  lineHeight = size + 4,
) {
  const lines = wrapText(text, font, size, maxWidth);
  lines.forEach((line, index) => {
    if (line)
      drawText(page, line, x, y - index * lineHeight, font, size, color);
  });
  return y - lines.length * lineHeight;
}

function formatAmount(amount: Prisma.Decimal, currency: string) {
  return formatIndianCurrency(amount, currency);
}

function drawAmount(
  page: PDFPage,
  amount: Prisma.Decimal,
  rightX: number,
  y: number,
  regularFont: PDFFont,
  rupeeFont: PDFFont,
  size: number,
  currency: string,
  negative = false,
) {
  if (currency !== "INR") {
    const text = `${negative ? "-" : ""}${formatAmount(amount, currency)}`;
    drawText(
      page,
      text,
      rightX - regularFont.widthOfTextAtSize(text, size),
      y,
      regularFont,
      size,
      negative ? RED : DARK,
    );
    return;
  }
  const symbol = "\u20b9";
  const number = formatAmount(amount, currency).slice(symbol.length);
  const prefix = negative ? "-" : "";
  const totalWidth =
    regularFont.widthOfTextAtSize(prefix, size) +
    rupeeFont.widthOfTextAtSize(symbol, size) +
    regularFont.widthOfTextAtSize(number, size);
  const startX = rightX - totalWidth;
  if (prefix) {
    drawText(page, prefix, startX, y, regularFont, size, RED);
  }
  const symbolX = startX + regularFont.widthOfTextAtSize(prefix, size);
  page.drawText(symbol, {
    x: symbolX,
    y,
    font: rupeeFont,
    size,
    color: negative ? RED : DARK,
  });
  drawText(
    page,
    number,
    symbolX + rupeeFont.widthOfTextAtSize(symbol, size),
    y,
    regularFont,
    size,
    negative ? RED : DARK,
  );
}

export async function generateQuotationPdf(
  quotation: QuotationPdfData,
): Promise<Uint8Array> {
  if (quotation.currency !== "INR") {
    throw new Error("Only configured INR quotations can be issued.");
  }
  const company = companySnapshot(quotation.companyDetailsSnapshot);
  const fontDirectory = resolve(process.cwd(), "public", "fonts");
  const [regularBytes, rupeeBytes] = await Promise.all([
    readFile(resolve(fontDirectory, "noto-sans-latin-400-normal.woff2")),
    readFile(resolve(fontDirectory, "noto-sans-latin-ext-400-normal.woff2")),
  ]);
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const regularFont = await document.embedFont(regularBytes, { subset: true });
  const rupeeFont = await document.embedFont(rupeeBytes, { subset: true });
  const pages: PDFPage[] = [];
  let page = document.addPage(PageSizes.A4);
  pages.push(page);
  let y = PAGE_HEIGHT - MARGIN;

  function addPage() {
    page = document.addPage(PageSizes.A4);
    pages.push(page);
    y = PAGE_HEIGHT - MARGIN;
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 8,
      width: PAGE_WIDTH,
      height: 8,
      color: PRIMARY,
    });
    if (pages.length > 1) {
      drawText(
        page,
        `ARCLIVOLABS SALES  |  ${quotation.quotationNumber}`,
        MARGIN,
        PAGE_HEIGHT - MARGIN,
        regularFont,
        8,
        SECONDARY,
      );
      y -= 22;
    }
  }

  function ensureSpace(height: number, tableHeader?: boolean) {
    if (y - height < MARGIN + 22) {
      page.drawRectangle({
        x: 0,
        y: PAGE_HEIGHT - 8,
        width: PAGE_WIDTH,
        height: 8,
        color: PRIMARY,
      });
      if (tableHeader) drawTableHeader();
    }
  }

  function drawSection(title: string) {
    ensureSpace(30);
    drawText(page, title.toUpperCase(), MARGIN, y, regularFont, 9, PRIMARY);
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.6,
      color: BORDER,
    });
    y -= 16;
  }

  function drawTableHeader() {
    const left = MARGIN;
    const right = PAGE_WIDTH - MARGIN;
    page.drawRectangle({
      x: left,
      y: y - 10,
      width: right - left,
      height: 24,
      color: MUTED,
    });
    drawText(page, "DESCRIPTION", left + 8, y - 2, regularFont, 8, SECONDARY);
    drawText(page, "QTY", 338, y - 2, regularFont, 8, SECONDARY);
    drawText(page, "UNIT", 386, y - 2, regularFont, 8, SECONDARY);
    drawText(page, "AMOUNT", right - 64, y - 2, regularFont, 8, SECONDARY);
    y -= 28;
  }

  addPage();
  page.drawText("ARCLIVOLABS", {
    x: MARGIN,
    y: y - 2,
    font: regularFont,
    size: 20,
    color: PRIMARY,
  });
  const companyName = company.companyName.trim();
  const companyNameLines = wrapText(companyName, regularFont, 10, 210);
  companyNameLines.forEach((line, index) =>
    drawText(
      page,
      line,
      PAGE_WIDTH - MARGIN - regularFont.widthOfTextAtSize(line, 10),
      y - index * 13,
      regularFont,
      10,
      DARK,
    ),
  );
  const companyContact = [
    company.companyAddress,
    company.companyPhone,
    company.companyEmail,
    company.companyWebsite,
    company.gstin ? `GSTIN: ${company.gstin}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const companyLines = wrapText(companyContact, regularFont, 8, 210);
  companyLines.forEach((line, index) =>
    drawText(
      page,
      line,
      PAGE_WIDTH - MARGIN - regularFont.widthOfTextAtSize(line, 8),
      y - 16 - index * 11,
      regularFont,
      8,
      SECONDARY,
    ),
  );
  y -= Math.max(56, companyLines.length * 11 + 18);

  drawText(page, "QUOTATION", MARGIN, y, regularFont, 22, DARK);
  y -= 22;
  drawText(
    page,
    quotation.quotationNumber,
    MARGIN,
    y,
    regularFont,
    10,
    PRIMARY,
  );
  const issuedDate = quotation.issuedAt ?? new Date();
  const dateFormatter = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  });
  const validUntil = dateFormatter.format(quotation.validUntil);
  drawText(
    page,
    `Issued: ${dateFormatter.format(issuedDate)}`,
    330,
    y + 10,
    regularFont,
    9,
    SECONDARY,
  );
  drawText(
    page,
    `Valid until: ${validUntil}`,
    330,
    y - 4,
    regularFont,
    9,
    SECONDARY,
  );
  y -= 30;

  drawSection("Prepared for");
  drawText(
    page,
    quotation.schoolNameSnapshot,
    MARGIN,
    y,
    regularFont,
    12,
    DARK,
  );
  y -= 17;
  if (quotation.schoolAddressSnapshot) {
    y = drawWrapped(
      page,
      quotation.schoolAddressSnapshot,
      MARGIN,
      y,
      245,
      regularFont,
      9,
    );
  }
  if (quotation.schoolContactSnapshot) {
    const contactY = PAGE_HEIGHT - 230;
    drawWrapped(
      page,
      quotation.schoolContactSnapshot,
      330,
      Math.min(y + 17, contactY),
      PAGE_WIDTH - MARGIN - 330,
      regularFont,
      9,
    );
  }
  y = Math.min(y, PAGE_HEIGHT - 256) - 16;

  drawSection("Quotation details");
  const details = [
    `Package: ${quotation.items.find((item) => item.itemType === "SUBSCRIPTION")?.itemName ?? quotation.pricingPlanVersion.plan.name}`,
    `Students: ${quotation.studentCount.toLocaleString("en-IN")}`,
    `Billing period: ${quotation.billingCycle === "ANNUAL" ? "Annual" : "Monthly"}`,
    `Sales partner: ${company.salesPartnerName} (${company.salesPartnerCode})`,
  ];
  details.forEach((detail) => {
    drawText(page, detail, MARGIN, y, regularFont, 9, SECONDARY);
    y -= 14;
  });
  y -= 6;

  drawSection("Commercial details");
  drawTableHeader();
  for (const item of quotation.items) {
    const label =
      item.itemType === "DISCOUNT"
        ? `Discount — ${item.itemName}`
        : item.itemName;
    const description = item.description ?? "";
    const nameLines = wrapText(label, regularFont, 9, 215);
    const descriptionLines = description
      ? wrapText(description, regularFont, 7, 215)
      : [];
    const rowHeight =
      Math.max(1, nameLines.length) * 11 + descriptionLines.length * 9 + 9;
    ensureSpace(rowHeight + 4, true);
    nameLines.forEach((line, index) =>
      drawText(page, line, MARGIN + 8, y - index * 11, regularFont, 9, DARK),
    );
    descriptionLines.forEach((line, index) =>
      drawText(
        page,
        line,
        MARGIN + 8,
        y - nameLines.length * 11 - index * 9,
        regularFont,
        7,
        SECONDARY,
      ),
    );
    drawText(
      page,
      item.quantity.toFixed(2).replace(/\.00$/, ""),
      338,
      y,
      regularFont,
      8,
      SECONDARY,
    );
    drawAmount(
      page,
      item.unitPrice,
      432,
      y,
      regularFont,
      rupeeFont,
      8,
      quotation.currency,
      item.itemType === "DISCOUNT",
    );
    drawAmount(
      page,
      item.amount,
      PAGE_WIDTH - MARGIN - 8,
      y,
      regularFont,
      rupeeFont,
      8,
      quotation.currency,
      item.itemType === "DISCOUNT",
    );
    y -= rowHeight;
    page.drawLine({
      start: { x: MARGIN, y: y + 4 },
      end: { x: PAGE_WIDTH - MARGIN, y: y + 4 },
      thickness: 0.35,
      color: BORDER,
    });
  }

  const totalRows = [
    { label: "Subtotal", value: quotation.subtotal, negative: false },
    { label: "Discounts", value: quotation.discountAmount, negative: true },
    { label: "Setup fee", value: quotation.setupFee, negative: false },
    { label: "Taxes", value: quotation.taxAmount, negative: false },
  ];
  ensureSpace(100);
  y -= 8;
  for (const row of totalRows) {
    drawText(page, row.label, 320, y, regularFont, 9, SECONDARY);
    drawAmount(
      page,
      row.value,
      PAGE_WIDTH - MARGIN - 8,
      y,
      regularFont,
      rupeeFont,
      9,
      quotation.currency,
      row.negative,
    );
    y -= 15;
  }
  y -= 2;
  page.drawRectangle({
    x: 310,
    y: y - 8,
    width: PAGE_WIDTH - MARGIN - 310,
    height: 32,
    color: MUTED,
  });
  drawText(page, "TOTAL", 320, y + 3, regularFont, 10, PRIMARY);
  drawAmount(
    page,
    quotation.totalAmount,
    PAGE_WIDTH - MARGIN - 8,
    y + 3,
    regularFont,
    rupeeFont,
    11,
    quotation.currency,
  );
  y -= 38;

  const features = quotation.pricingPlanVersion.features.filter(
    (feature) => feature.isIncluded,
  );
  if (features.length) {
    drawSection("Included features");
    for (const feature of features) {
      const text = feature.description
        ? `${feature.featureName}: ${feature.description}`
        : feature.featureName;
      const lines = wrapText(
        text,
        regularFont,
        8,
        PAGE_WIDTH - MARGIN * 2 - 12,
      );
      const blockHeight = lines.length * 11;
      ensureSpace(blockHeight + 6);
      drawText(page, "-", MARGIN + 2, y, regularFont, 8, PRIMARY);
      lines.forEach((line, index) =>
        drawText(
          page,
          line,
          MARGIN + 14,
          y - index * 11,
          regularFont,
          8,
          SECONDARY,
        ),
      );
      y -= blockHeight + 4;
    }
  }

  if (quotation.termsSnapshot.trim()) {
    drawSection("Terms and conditions");
    const termsLines = wrapText(
      quotation.termsSnapshot.trim(),
      regularFont,
      8,
      PAGE_WIDTH - MARGIN * 2,
    );
    for (const line of termsLines) {
      ensureSpace(12);
      drawText(page, line, MARGIN, y, regularFont, 8, SECONDARY);
      y -= 11;
    }
  }
  ensureSpace(30);
  drawText(
    page,
    "This document is a quotation, not a tax invoice.",
    MARGIN,
    y - 4,
    regularFont,
    8,
    SECONDARY,
  );

  pages.forEach((pdfPage, index) => {
    pdfPage.drawLine({
      start: { x: MARGIN, y: 30 },
      end: { x: PAGE_WIDTH - MARGIN, y: 30 },
      thickness: 0.5,
      color: BORDER,
    });
    drawText(
      pdfPage,
      `Quotation ${quotation.quotationNumber}`,
      MARGIN,
      18,
      regularFont,
      7,
      SECONDARY,
    );
    const pageNumber = `Page ${index + 1} of ${pages.length}`;
    drawText(
      pdfPage,
      pageNumber,
      PAGE_WIDTH - MARGIN - regularFont.widthOfTextAtSize(pageNumber, 7),
      18,
      regularFont,
      7,
      SECONDARY,
    );
  });

  return document.save({ useObjectStreams: false });
}
