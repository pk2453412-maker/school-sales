-- CreateEnum
CREATE TYPE "DemoEnvironmentType" AS ENUM ('SCHOOL_ADMIN_PANEL', 'TEACHER_PORTAL', 'STUDENT_PORTAL', 'PARENT_PORTAL', 'SCHOOL_WEBSITE');

CREATE SEQUENCE "demo_booking_code_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE "quotation_number_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;

-- CreateEnum
CREATE TYPE "DemoType" AS ENUM ('ONLINE_MEETING', 'SCHOOL_VISIT', 'PHONE_DEMO');

-- CreateEnum
CREATE TYPE "DemoBookingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "DemoOutcome" AS ENUM ('INTERESTED', 'PRICING_REQUESTED', 'REQUIRES_ANOTHER_DEMO', 'DECISION_PENDING', 'NOT_INTERESTED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "DemoBookingHistoryAction" AS ENUM ('SCHEDULED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "PricingType" AS ENUM ('PER_STUDENT', 'FLAT_RATE', 'HYBRID');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "AddonBillingCycle" AS ENUM ('MONTHLY', 'ANNUAL', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'ISSUED', 'ACCEPTANCE_REPORTED', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "QuotationItemType" AS ENUM ('SUBSCRIPTION', 'SETUP_FEE', 'ADDON', 'DISCOUNT', 'TAX');

-- CreateEnum
CREATE TYPE "QuotationDiscountStatus" AS ENUM ('NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "QuotationActivityAction" AS ENUM ('CREATED', 'ISSUED', 'DOWNLOADED', 'SHARED', 'SHARE_REVOKED', 'REVISION_CREATED', 'DISCOUNT_REQUESTED', 'DISCOUNT_APPROVED', 'DISCOUNT_REJECTED', 'ACCEPTANCE_REPORTED', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LeadActivityType" ADD VALUE 'DEMO_BOOKING_SCHEDULED';
ALTER TYPE "LeadActivityType" ADD VALUE 'DEMO_BOOKING_RESCHEDULED';
ALTER TYPE "LeadActivityType" ADD VALUE 'DEMO_BOOKING_COMPLETED';
ALTER TYPE "LeadActivityType" ADD VALUE 'DEMO_BOOKING_CANCELLED';
ALTER TYPE "LeadActivityType" ADD VALUE 'QUOTATION_CREATED';
ALTER TYPE "LeadActivityType" ADD VALUE 'QUOTATION_ISSUED';
ALTER TYPE "LeadActivityType" ADD VALUE 'QUOTATION_SHARED';
ALTER TYPE "LeadActivityType" ADD VALUE 'QUOTATION_ACCEPTANCE_REPORTED';
ALTER TYPE "LeadActivityType" ADD VALUE 'QUOTATION_CANCELLED';

-- AlterTable
ALTER TABLE "FollowUp" ADD COLUMN     "demoBookingId" TEXT;

-- CreateTable
CREATE TABLE "DemoEnvironment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "demoUrl" TEXT NOT NULL,
    "demoType" "DemoEnvironmentType" NOT NULL,
    "instructions" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoEnvironment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoBooking" (
    "id" TEXT NOT NULL,
    "bookingCode" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "demoType" "DemoType" NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "contactPerson" TEXT,
    "meetingUrl" TEXT,
    "meetingLocation" TEXT,
    "notes" TEXT,
    "status" "DemoBookingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "completedAt" TIMESTAMP(3),
    "outcome" "DemoOutcome",
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoBookingHistory" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "action" "DemoBookingHistoryAction" NOT NULL,
    "previousScheduledAt" TIMESTAMP(3),
    "newScheduledAt" TIMESTAMP(3),
    "previousStatus" "DemoBookingStatus",
    "newStatus" "DemoBookingStatus",
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DemoBookingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingPlan" (
    "id" TEXT NOT NULL,
    "planCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "pricingType" "PricingType" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "billingCycleOptions" "BillingCycle"[] DEFAULT ARRAY['MONTHLY']::"BillingCycle"[],
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingPlanVersion" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "pricePerStudent" DECIMAL(12,2),
    "flatSubscriptionPrice" DECIMAL(12,2),
    "minimumSubscriptionAmount" DECIMAL(12,2),
    "setupFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "monthlyDiscount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "annualDiscount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveUntil" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PricingPlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingPlanFeature" (
    "id" TEXT NOT NULL,
    "planVersionId" TEXT NOT NULL,
    "featureName" TEXT NOT NULL,
    "description" TEXT,
    "isIncluded" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PricingPlanFeature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingAddon" (
    "id" TEXT NOT NULL,
    "planId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "pricingType" "PricingType" NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "billingCycle" "AddonBillingCycle" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingAddon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quotation" (
    "id" TEXT NOT NULL,
    "quotationNumber" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "pricingPlanVersionId" TEXT NOT NULL,
    "revisionNumber" INTEGER NOT NULL DEFAULT 1,
    "previousQuotationId" TEXT,
    "schoolNameSnapshot" TEXT NOT NULL,
    "schoolAddressSnapshot" TEXT,
    "schoolContactSnapshot" TEXT,
    "studentCount" INTEGER NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "discountStatus" "QuotationDiscountStatus" NOT NULL DEFAULT 'NOT_REQUESTED',
    "discountReviewedById" TEXT,
    "discountReviewedAt" TIMESTAMP(3),
    "discountReviewNote" TEXT,
    "setupFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "issuedAt" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3) NOT NULL,
    "termsSnapshot" TEXT NOT NULL,
    "companyDetailsSnapshot" JSONB NOT NULL,
    "pdfStorageKey" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationItem" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "description" TEXT,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "itemType" "QuotationItemType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotationItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationActivity" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "action" "QuotationActivityAction" NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotationActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationShareToken" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotationShareToken_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "DemoBooking"
    ADD CONSTRAINT "DemoBooking_durationMinutes_check"
    CHECK ("durationMinutes" BETWEEN 15 AND 120),
    ADD CONSTRAINT "DemoBooking_completion_fields_check"
    CHECK (
        (("status" IN ('COMPLETED', 'NO_SHOW')) = ("completedAt" IS NOT NULL))
        AND (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL))
    );

ALTER TABLE "PricingPlanVersion"
    ADD CONSTRAINT "PricingPlanVersion_nonnegative_amounts_check"
    CHECK (
        ("pricePerStudent" IS NULL OR "pricePerStudent" >= 0)
        AND ("flatSubscriptionPrice" IS NULL OR "flatSubscriptionPrice" >= 0)
        AND ("minimumSubscriptionAmount" IS NULL OR "minimumSubscriptionAmount" >= 0)
        AND "setupFee" >= 0
        AND "monthlyDiscount" BETWEEN 0 AND 100
        AND "annualDiscount" BETWEEN 0 AND 100
        AND ("effectiveUntil" IS NULL OR "effectiveUntil" > "effectiveFrom")
    );

ALTER TABLE "PricingAddon"
    ADD CONSTRAINT "PricingAddon_price_check"
    CHECK ("price" >= 0);

ALTER TABLE "Quotation"
    ADD CONSTRAINT "Quotation_studentCount_check"
    CHECK ("studentCount" > 0),
    ADD CONSTRAINT "Quotation_nonnegative_amounts_check"
    CHECK (
        "subtotal" >= 0
        AND "discountAmount" >= 0
        AND "discountPercent" BETWEEN 0 AND 100
        AND "setupFee" >= 0
        AND "taxAmount" >= 0
        AND "totalAmount" >= 0
    );

ALTER TABLE "QuotationItem"
    ADD CONSTRAINT "QuotationItem_nonnegative_amounts_check"
    CHECK ("quantity" >= 0 AND "unitPrice" >= 0 AND "amount" >= 0);

-- CreateIndex
CREATE INDEX "DemoEnvironment_isActive_sortOrder_idx" ON "DemoEnvironment"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "DemoEnvironment_createdById_createdAt_idx" ON "DemoEnvironment"("createdById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DemoBooking_bookingCode_key" ON "DemoBooking"("bookingCode");

-- CreateIndex
CREATE UNIQUE INDEX "DemoBooking_idempotencyKey_key" ON "DemoBooking"("idempotencyKey");

-- CreateIndex
CREATE INDEX "DemoBooking_partnerId_status_scheduledAt_idx" ON "DemoBooking"("partnerId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "DemoBooking_leadId_status_scheduledAt_idx" ON "DemoBooking"("leadId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "DemoBooking_createdById_createdAt_idx" ON "DemoBooking"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "DemoBookingHistory_bookingId_createdAt_idx" ON "DemoBookingHistory"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "DemoBookingHistory_performedById_createdAt_idx" ON "DemoBookingHistory"("performedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PricingPlan_planCode_key" ON "PricingPlan"("planCode");

-- CreateIndex
CREATE INDEX "PricingPlan_isActive_sortOrder_idx" ON "PricingPlan"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "PricingPlanVersion_planId_effectiveFrom_effectiveUntil_idx" ON "PricingPlanVersion"("planId", "effectiveFrom", "effectiveUntil");

-- CreateIndex
CREATE INDEX "PricingPlanVersion_effectiveFrom_effectiveUntil_idx" ON "PricingPlanVersion"("effectiveFrom", "effectiveUntil");

-- CreateIndex
CREATE UNIQUE INDEX "PricingPlanVersion_planId_version_key" ON "PricingPlanVersion"("planId", "version");

-- CreateIndex
CREATE INDEX "PricingPlanFeature_planVersionId_sortOrder_idx" ON "PricingPlanFeature"("planVersionId", "sortOrder");

-- CreateIndex
CREATE INDEX "PricingAddon_planId_isActive_idx" ON "PricingAddon"("planId", "isActive");

-- CreateIndex
CREATE INDEX "PricingAddon_isActive_billingCycle_idx" ON "PricingAddon"("isActive", "billingCycle");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_quotationNumber_key" ON "Quotation"("quotationNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_idempotencyKey_key" ON "Quotation"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Quotation_leadId_createdAt_idx" ON "Quotation"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "Quotation_partnerId_status_createdAt_idx" ON "Quotation"("partnerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Quotation_status_validUntil_idx" ON "Quotation"("status", "validUntil");

-- CreateIndex
CREATE INDEX "Quotation_pricingPlanVersionId_idx" ON "Quotation"("pricingPlanVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_previousQuotationId_revisionNumber_key" ON "Quotation"("previousQuotationId", "revisionNumber");

-- CreateIndex
CREATE INDEX "QuotationItem_quotationId_createdAt_idx" ON "QuotationItem"("quotationId", "createdAt");

-- CreateIndex
CREATE INDEX "QuotationActivity_quotationId_createdAt_idx" ON "QuotationActivity"("quotationId", "createdAt");

-- CreateIndex
CREATE INDEX "QuotationActivity_performedById_createdAt_idx" ON "QuotationActivity"("performedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuotationShareToken_tokenHash_key" ON "QuotationShareToken"("tokenHash");

-- CreateIndex
CREATE INDEX "QuotationShareToken_quotationId_expiresAt_revokedAt_idx" ON "QuotationShareToken"("quotationId", "expiresAt", "revokedAt");

-- CreateIndex
CREATE INDEX "QuotationShareToken_createdById_createdAt_idx" ON "QuotationShareToken"("createdById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FollowUp_demoBookingId_key" ON "FollowUp"("demoBookingId");

-- AddForeignKey
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_demoBookingId_fkey" FOREIGN KEY ("demoBookingId") REFERENCES "DemoBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoEnvironment" ADD CONSTRAINT "DemoEnvironment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoBookingHistory" ADD CONSTRAINT "DemoBookingHistory_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "DemoBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoBookingHistory" ADD CONSTRAINT "DemoBookingHistory_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingPlanVersion" ADD CONSTRAINT "PricingPlanVersion_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PricingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingPlanVersion" ADD CONSTRAINT "PricingPlanVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingPlanFeature" ADD CONSTRAINT "PricingPlanFeature_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "PricingPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingAddon" ADD CONSTRAINT "PricingAddon_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PricingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_pricingPlanVersionId_fkey" FOREIGN KEY ("pricingPlanVersionId") REFERENCES "PricingPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_discountReviewedById_fkey" FOREIGN KEY ("discountReviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_previousQuotationId_fkey" FOREIGN KEY ("previousQuotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationItem" ADD CONSTRAINT "QuotationItem_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationActivity" ADD CONSTRAINT "QuotationActivity_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationActivity" ADD CONSTRAINT "QuotationActivity_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationShareToken" ADD CONSTRAINT "QuotationShareToken_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationShareToken" ADD CONSTRAINT "QuotationShareToken_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

