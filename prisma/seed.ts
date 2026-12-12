import { argon2id, hash } from "argon2";
import { AccountStatus, PrismaClient, UserRole } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();
const emailSchema = z.string().trim().email();
const passwordSchema = z.string().min(12);

const SUGGESTED_TRAINING_MODULES = [
  {
    title: "1. Getting Started with ArclivoLabs",
    description:
      "Portal navigation, lead ownership rules, and your partner operating checklist.",
    content:
      "Welcome to the ArclivoLabs Sales Partner Portal. Partners primarily build their own school pipeline, keep call and follow-up records current, issue approved quotations, and earn verified commissions upon client payment clearance.",
    estimatedDuration: 8,
    sortOrder: 1,
  },
  {
    title: "2. Understanding School ERP",
    description:
      "Core admissions, fee management, attendance, exams, and administrative reporting workflows.",
    content:
      "Walk schools through day-to-day operational savings: paperless student records, transparent fee collection receipts, fast attendance summaries, and clean role permissions.",
    estimatedDuration: 12,
    sortOrder: 2,
  },
  {
    title: "3. Finding Potential Schools",
    description:
      "Practical territory mapping for private, state-board, and CBSE/ICSE schools.",
    content:
      "Prioritize schools managing fee ledgers on spreadsheets or fragmented tools. Always add the school cleanly inside My Leads before outreach to check duplicate protection.",
    estimatedDuration: 10,
    sortOrder: 3,
  },
  {
    title: "4. Approaching School Directors",
    description:
      "Short, respectful discovery outreach to principals, directors, and trustees.",
    content:
      "Focus on two concrete operational challenges: reducing fee reconciliation effort and simplifying parent/staff communication.",
    estimatedDuration: 10,
    sortOrder: 4,
  },
  {
    title: "5. Explaining Product Benefits",
    description:
      "Connecting school size and pain points to specific ERP modules.",
    content:
      "Adapt your conversation to student count and current workflow bottlenecks rather than reading a generic feature list.",
    estimatedDuration: 10,
    sortOrder: 5,
  },
  {
    title: "6. Conducting a Live Demo",
    description:
      "How to run a focused 20-minute live walkthrough using approved environments.",
    content:
      "Confirm key stakeholders before the call, use the approved demo link under Resources, demonstrate fee receipts and attendance first, and log the demo outcome immediately afterwards.",
    estimatedDuration: 15,
    sortOrder: 6,
  },
  {
    title: "7. Preparing Quotations",
    description:
      "Using the pricing calculator and generating professional institutional quotations.",
    content:
      "Use accurate student strength, select the appropriate billing cycle and optional add-ons, and share the secure expiring quotation link cleanly.",
    estimatedDuration: 10,
    sortOrder: 7,
  },
  {
    title: "8. Handling Pricing Objections",
    description:
      "Responding calmly to budget questions and installment requests.",
    content:
      "Frame pricing around per-student monthly value, administrative hours saved, and reduced fee leakage.",
    estimatedDuration: 10,
    sortOrder: 8,
  },
  {
    title: "9. Closing School Deals",
    description:
      "Guiding schools through registration approval, payment verification, and onboarding.",
    content:
      "Once a quotation is accepted, share the registration link, assist with accurate payment reference reporting, and stay responsive during admin onboarding.",
    estimatedDuration: 12,
    sortOrder: 9,
  },
  {
    title: "10. Understanding Commissions and Payouts",
    description:
      "How verified payments translate into approved commissions and bank/UPI payouts.",
    content:
      "Commissions generate only from administrator-verified school payments using exact Decimal rates configured for lead source. Pending commissions require admin approval before payout requests.",
    estimatedDuration: 10,
    sortOrder: 10,
  },
];

async function main() {
  const email = emailSchema.parse(process.env.ADMIN_EMAIL).toLowerCase();
  const password = passwordSchema.parse(process.env.ADMIN_INITIAL_PASSWORD);
  const existing = await prisma.user.findUnique({ where: { email } });

  let adminId: string;
  if (existing) {
    if (existing.role !== UserRole.ADMIN) {
      throw new Error(
        "ADMIN_EMAIL is already assigned to a non-administrator account.",
      );
    }
    adminId = existing.id;
    console.info("Administrator already exists; no account changes were made.");
  } else {
    const created = await prisma.user.create({
      data: {
        email,
        fullName: "ArclivoLabs Administrator",
        passwordHash: await hash(password, { type: argon2id }),
        role: UserRole.ADMIN,
        status: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    adminId = created.id;
    console.info("Administrator account created.");
  }

  // Non-destructive defaults if missing
  await prisma.systemSetting.upsert({
    where: { key: "business.timezone" },
    create: {
      key: "business.timezone",
      value: process.env.BUSINESS_TIMEZONE || "Asia/Kolkata",
    },
    update: {},
  });

  const existingRuleCount = await prisma.commissionRule.count();
  if (existingRuleCount === 0) {
    const effectiveFrom = new Date();
    await prisma.commissionRule.createMany({
      data: [
        {
          name: "Self-Generated Lead Rate (Suggested Default 30%)",
          leadSource: "SELF_GENERATED",
          rate: "30.00",
          priority: 100,
          applicablePaymentType: "INITIAL",
          isActive: true,
          effectiveFrom,
          createdById: adminId,
        },
        {
          name: "Company-Assigned Lead Rate (Suggested Default 15%)",
          leadSource: "COMPANY_ASSIGNED",
          rate: "15.00",
          priority: 100,
          applicablePaymentType: "INITIAL",
          isActive: true,
          effectiveFrom,
          createdById: adminId,
        },
        {
          name: "Referral-Only Acquisition Rate (Suggested Default 5%)",
          leadSource: "REFERRAL",
          rate: "5.00",
          priority: 100,
          applicablePaymentType: "INITIAL",
          isActive: true,
          effectiveFrom,
          createdById: adminId,
        },
      ],
    });
    console.info(
      "Initialized default suggested commission rules (30%/15%/5%).",
    );
  }

  const existingTrainingCount = await prisma.trainingModule.count();
  if (existingTrainingCount === 0) {
    await prisma.trainingModule.createMany({
      data: SUGGESTED_TRAINING_MODULES.map((mod) => ({
        ...mod,
        isPublished: true,
      })),
    });
    console.info("Initialized 10 suggested partner training modules.");
  }
}

main()
  .catch((error: unknown) => {
    console.error("Administrator seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
