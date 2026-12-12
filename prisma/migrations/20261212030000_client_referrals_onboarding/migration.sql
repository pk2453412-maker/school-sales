CREATE SEQUENCE "referral_code_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE "school_registration_code_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE "school_client_code_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE "client_payment_code_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;

-- CreateEnum
CREATE TYPE "SchoolRegistrationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RegistrationActivityAction" AS ENUM ('SUBMITTED', 'REVIEWED', 'CHANGES_REQUESTED', 'UPDATED', 'APPROVED', 'REJECTED', 'CANCELLED', 'ATTRIBUTION_RESOLVED');

-- CreateEnum
CREATE TYPE "SchoolClientStatus" AS ENUM ('ONBOARDING', 'ACTIVE', 'SUSPENDED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING_ACTIVATION', 'TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ClientPaymentMethod" AS ENUM ('UPI', 'BANK_TRANSFER', 'CHEQUE', 'CASH', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentVerificationStatus" AS ENUM ('REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PaymentActivityAction" AS ENUM ('REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'REVERSED', 'REVERSAL_RECORDED', 'NOTE_ADDED');

-- CreateEnum
CREATE TYPE "ReferralAttributionType" AS ENUM ('REFERRAL_LINK', 'EXISTING_LEAD', 'COMPANY_ASSIGNED', 'DIRECT');

-- CreateEnum
CREATE TYPE "ReferralAttributionStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CONFLICT', 'REJECTED');

-- CreateEnum
CREATE TYPE "ClientOnboardingStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "OnboardingTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ClientActivityType" AS ENUM ('REGISTRATION_SUBMITTED', 'REGISTRATION_REVIEWED', 'REGISTRATION_CHANGES_REQUESTED', 'PAYMENT_REPORTED', 'PAYMENT_VERIFIED', 'PAYMENT_REVERSED', 'PAYMENT_REJECTED', 'CLIENT_CONVERTED', 'SUBSCRIPTION_ACTIVATED', 'ONBOARDING_STARTED', 'ONBOARDING_UPDATED', 'ERP_PROVISIONED', 'CLIENT_STATUS_CHANGED');

-- CreateEnum
CREATE TYPE "RegistrationTokenPurpose" AS ENUM ('REGISTRATION', 'STATUS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LeadActivityType" ADD VALUE 'REFERRAL_ENQUIRY';
ALTER TYPE "LeadActivityType" ADD VALUE 'CLIENT_REGISTRATION_SUBMITTED';
ALTER TYPE "LeadActivityType" ADD VALUE 'CLIENT_CONVERTED';
ALTER TYPE "LeadActivityType" ADD VALUE 'PAYMENT_REPORTED';
ALTER TYPE "LeadActivityType" ADD VALUE 'PAYMENT_VERIFIED';
ALTER TYPE "LeadActivityType" ADD VALUE 'PAYMENT_REVERSED';

-- CreateTable
CREATE TABLE "SchoolRegistration" (
    "id" TEXT NOT NULL,
    "registrationCode" TEXT NOT NULL,
    "leadId" TEXT,
    "attributedPartnerId" TEXT,
    "quotationId" TEXT,
    "referralLinkId" TEXT,
    "schoolName" TEXT NOT NULL,
    "contactPersonName" TEXT NOT NULL,
    "primaryPhone" TEXT NOT NULL,
    "email" TEXT,
    "website" TEXT,
    "udiseCode" TEXT,
    "existingSoftware" TEXT,
    "studentCount" INTEGER,
    "address" TEXT,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "state" TEXT,
    "pinCode" TEXT,
    "requirements" TEXT,
    "privacyNoticeVersion" TEXT NOT NULL,
    "termsAcceptedAt" TIMESTAMP(3),
    "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
    "marketingConsentAt" TIMESTAMP(3),
    "allowPartialPayment" BOOLEAN NOT NULL DEFAULT false,
    "minimumPaymentAmount" DECIMAL(12,2),
    "paymentClarification" TEXT,
    "status" "SchoolRegistrationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "rejectionReason" TEXT,
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolClient" (
    "id" TEXT NOT NULL,
    "clientCode" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "salesPartnerId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "legalSchoolName" TEXT,
    "schoolType" TEXT,
    "udiseCode" TEXT,
    "studentCount" INTEGER NOT NULL,
    "contactPersonName" TEXT NOT NULL,
    "contactPersonRole" TEXT,
    "primaryPhone" TEXT NOT NULL,
    "email" TEXT,
    "website" TEXT,
    "address" TEXT,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "state" TEXT,
    "pinCode" TEXT,
    "clientSource" "LeadSource" NOT NULL,
    "status" "SchoolClientStatus" NOT NULL DEFAULT 'ONBOARDING',
    "convertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolSubscription" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "pricingPlanVersionId" TEXT NOT NULL,
    "planNameSnapshot" TEXT NOT NULL,
    "studentCount" INTEGER NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "contractAmount" DECIMAL(12,2) NOT NULL,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING_ACTIVATION',
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientPayment" (
    "id" TEXT NOT NULL,
    "paymentCode" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "clientId" TEXT,
    "quotationId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "paymentMethod" "ClientPaymentMethod" NOT NULL,
    "transactionReference" TEXT,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "verificationStatus" "PaymentVerificationStatus" NOT NULL DEFAULT 'REPORTED',
    "reportedById" TEXT,
    "reportedByName" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "reversesPaymentId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvidence" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PaymentEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferralLink" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "referralCode" TEXT NOT NULL,
    "campaignName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReferralLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferralVisit" (
    "id" TEXT NOT NULL,
    "referralLinkId" TEXT NOT NULL,
    "anonymousSessionIdentifier" TEXT NOT NULL,
    "visitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferralVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferralAttribution" (
    "id" TEXT NOT NULL,
    "referralLinkId" TEXT,
    "registrationId" TEXT NOT NULL,
    "leadId" TEXT,
    "attributedPartnerId" TEXT,
    "attributionType" "ReferralAttributionType" NOT NULL,
    "attributionStatus" "ReferralAttributionStatus" NOT NULL DEFAULT 'PENDING',
    "attributedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReferralAttribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientOnboarding" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "assignedAdminId" TEXT,
    "onboardingStatus" "ClientOnboardingStatus" NOT NULL DEFAULT 'PENDING',
    "externalSchoolId" TEXT,
    "schoolPortalUrl" TEXT,
    "schoolWebsiteUrl" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientOnboarding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnboardingTask" (
    "id" TEXT NOT NULL,
    "onboardingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "OnboardingTaskStatus" NOT NULL DEFAULT 'TODO',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "completedById" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientActivity" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "performedById" TEXT,
    "activityType" "ClientActivityType" NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentActivity" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "performedById" TEXT,
    "performedByName" TEXT,
    "action" "PaymentActivityAction" NOT NULL,
    "previousStatus" "PaymentVerificationStatus",
    "newStatus" "PaymentVerificationStatus",
    "amount" DECIMAL(12,2),
    "notes" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolRegistrationActivity" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "performedById" TEXT,
    "performedByName" TEXT,
    "action" "RegistrationActivityAction" NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchoolRegistrationActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistrationToken" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "purpose" "RegistrationTokenPurpose" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegistrationToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SchoolRegistration_registrationCode_key" ON "SchoolRegistration"("registrationCode");

-- CreateIndex
CREATE INDEX "SchoolRegistration_status_submittedAt_idx" ON "SchoolRegistration"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "SchoolRegistration_attributedPartnerId_status_submittedAt_idx" ON "SchoolRegistration"("attributedPartnerId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "SchoolRegistration_primaryPhone_createdAt_idx" ON "SchoolRegistration"("primaryPhone", "createdAt");

-- CreateIndex
CREATE INDEX "SchoolRegistration_email_createdAt_idx" ON "SchoolRegistration"("email", "createdAt");

-- CreateIndex
CREATE INDEX "SchoolRegistration_udiseCode_idx" ON "SchoolRegistration"("udiseCode");

-- CreateIndex
CREATE INDEX "SchoolRegistration_leadId_status_idx" ON "SchoolRegistration"("leadId", "status");

-- CreateIndex
CREATE INDEX "SchoolRegistration_quotationId_idx" ON "SchoolRegistration"("quotationId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolClient_clientCode_key" ON "SchoolClient"("clientCode");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolClient_leadId_key" ON "SchoolClient"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolClient_registrationId_key" ON "SchoolClient"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolClient_udiseCode_key" ON "SchoolClient"("udiseCode");

-- CreateIndex
CREATE INDEX "SchoolClient_salesPartnerId_status_convertedAt_idx" ON "SchoolClient"("salesPartnerId", "status", "convertedAt");

-- CreateIndex
CREATE INDEX "SchoolClient_status_convertedAt_idx" ON "SchoolClient"("status", "convertedAt");

-- CreateIndex
CREATE INDEX "SchoolClient_city_state_idx" ON "SchoolClient"("city", "state");

-- CreateIndex
CREATE INDEX "SchoolClient_primaryPhone_idx" ON "SchoolClient"("primaryPhone");

-- CreateIndex
CREATE INDEX "SchoolSubscription_clientId_status_idx" ON "SchoolSubscription"("clientId", "status");

-- CreateIndex
CREATE INDEX "SchoolSubscription_status_endDate_idx" ON "SchoolSubscription"("status", "endDate");

-- CreateIndex
CREATE INDEX "SchoolSubscription_quotationId_idx" ON "SchoolSubscription"("quotationId");

-- CreateIndex
CREATE INDEX "SchoolSubscription_pricingPlanVersionId_idx" ON "SchoolSubscription"("pricingPlanVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientPayment_paymentCode_key" ON "ClientPayment"("paymentCode");

-- CreateIndex
CREATE UNIQUE INDEX "ClientPayment_reversesPaymentId_key" ON "ClientPayment"("reversesPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientPayment_idempotencyKey_key" ON "ClientPayment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ClientPayment_registrationId_verificationStatus_createdAt_idx" ON "ClientPayment"("registrationId", "verificationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "ClientPayment_clientId_verificationStatus_paymentDate_idx" ON "ClientPayment"("clientId", "verificationStatus", "paymentDate");

-- CreateIndex
CREATE INDEX "ClientPayment_quotationId_idx" ON "ClientPayment"("quotationId");

-- CreateIndex
CREATE INDEX "ClientPayment_subscriptionId_idx" ON "ClientPayment"("subscriptionId");

-- CreateIndex
CREATE INDEX "ClientPayment_transactionReference_idx" ON "ClientPayment"("transactionReference");

-- CreateIndex
CREATE INDEX "ClientPayment_verificationStatus_paymentDate_idx" ON "ClientPayment"("verificationStatus", "paymentDate");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvidence_storageKey_key" ON "PaymentEvidence"("storageKey");

-- CreateIndex
CREATE INDEX "PaymentEvidence_paymentId_createdAt_idx" ON "PaymentEvidence"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentEvidence_uploadedById_createdAt_idx" ON "PaymentEvidence"("uploadedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReferralLink_referralCode_key" ON "ReferralLink"("referralCode");

-- CreateIndex
CREATE INDEX "ReferralLink_partnerId_isActive_createdAt_idx" ON "ReferralLink"("partnerId", "isActive", "createdAt");

-- CreateIndex
CREATE INDEX "ReferralLink_isActive_expiresAt_idx" ON "ReferralLink"("isActive", "expiresAt");

-- CreateIndex
CREATE INDEX "ReferralVisit_referralLinkId_visitedAt_idx" ON "ReferralVisit"("referralLinkId", "visitedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReferralVisit_referralLinkId_anonymousSessionIdentifier_key" ON "ReferralVisit"("referralLinkId", "anonymousSessionIdentifier");

-- CreateIndex
CREATE INDEX "ReferralAttribution_registrationId_createdAt_idx" ON "ReferralAttribution"("registrationId", "createdAt");

-- CreateIndex
CREATE INDEX "ReferralAttribution_leadId_attributionStatus_idx" ON "ReferralAttribution"("leadId", "attributionStatus");

-- CreateIndex
CREATE INDEX "ReferralAttribution_attributedPartnerId_attributionStatus_a_idx" ON "ReferralAttribution"("attributedPartnerId", "attributionStatus", "attributedAt");

-- CreateIndex
CREATE INDEX "ReferralAttribution_referralLinkId_attributionStatus_idx" ON "ReferralAttribution"("referralLinkId", "attributionStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ClientOnboarding_clientId_key" ON "ClientOnboarding"("clientId");

-- CreateIndex
CREATE INDEX "ClientOnboarding_onboardingStatus_updatedAt_idx" ON "ClientOnboarding"("onboardingStatus", "updatedAt");

-- CreateIndex
CREATE INDEX "ClientOnboarding_assignedAdminId_onboardingStatus_idx" ON "ClientOnboarding"("assignedAdminId", "onboardingStatus");

-- CreateIndex
CREATE INDEX "OnboardingTask_onboardingId_sortOrder_idx" ON "OnboardingTask"("onboardingId", "sortOrder");

-- CreateIndex
CREATE INDEX "OnboardingTask_status_updatedAt_idx" ON "OnboardingTask"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "ClientActivity_clientId_createdAt_idx" ON "ClientActivity"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "ClientActivity_performedById_createdAt_idx" ON "ClientActivity"("performedById", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentActivity_paymentId_createdAt_idx" ON "PaymentActivity"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentActivity_performedById_createdAt_idx" ON "PaymentActivity"("performedById", "createdAt");

-- CreateIndex
CREATE INDEX "SchoolRegistrationActivity_registrationId_createdAt_idx" ON "SchoolRegistrationActivity"("registrationId", "createdAt");

-- CreateIndex
CREATE INDEX "SchoolRegistrationActivity_performedById_createdAt_idx" ON "SchoolRegistrationActivity"("performedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationToken_tokenHash_key" ON "RegistrationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RegistrationToken_registrationId_purpose_expiresAt_idx" ON "RegistrationToken"("registrationId", "purpose", "expiresAt");

-- CreateIndex
CREATE INDEX "RegistrationToken_expiresAt_revokedAt_idx" ON "RegistrationToken"("expiresAt", "revokedAt");

-- AddForeignKey
ALTER TABLE "SchoolRegistration" ADD CONSTRAINT "SchoolRegistration_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolRegistration" ADD CONSTRAINT "SchoolRegistration_attributedPartnerId_fkey" FOREIGN KEY ("attributedPartnerId") REFERENCES "SalesPartner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolRegistration" ADD CONSTRAINT "SchoolRegistration_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolRegistration" ADD CONSTRAINT "SchoolRegistration_referralLinkId_fkey" FOREIGN KEY ("referralLinkId") REFERENCES "ReferralLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolRegistration" ADD CONSTRAINT "SchoolRegistration_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolClient" ADD CONSTRAINT "SchoolClient_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolClient" ADD CONSTRAINT "SchoolClient_salesPartnerId_fkey" FOREIGN KEY ("salesPartnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolClient" ADD CONSTRAINT "SchoolClient_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "SchoolRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolClient" ADD CONSTRAINT "SchoolClient_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolClient" ADD CONSTRAINT "SchoolClient_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolSubscription" ADD CONSTRAINT "SchoolSubscription_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "SchoolClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolSubscription" ADD CONSTRAINT "SchoolSubscription_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolSubscription" ADD CONSTRAINT "SchoolSubscription_pricingPlanVersionId_fkey" FOREIGN KEY ("pricingPlanVersionId") REFERENCES "PricingPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "SchoolRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "SchoolClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "SchoolSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPayment" ADD CONSTRAINT "ClientPayment_reversesPaymentId_fkey" FOREIGN KEY ("reversesPaymentId") REFERENCES "ClientPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvidence" ADD CONSTRAINT "PaymentEvidence_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "ClientPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvidence" ADD CONSTRAINT "PaymentEvidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralLink" ADD CONSTRAINT "ReferralLink_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralVisit" ADD CONSTRAINT "ReferralVisit_referralLinkId_fkey" FOREIGN KEY ("referralLinkId") REFERENCES "ReferralLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralAttribution" ADD CONSTRAINT "ReferralAttribution_referralLinkId_fkey" FOREIGN KEY ("referralLinkId") REFERENCES "ReferralLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralAttribution" ADD CONSTRAINT "ReferralAttribution_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "SchoolRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralAttribution" ADD CONSTRAINT "ReferralAttribution_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralAttribution" ADD CONSTRAINT "ReferralAttribution_attributedPartnerId_fkey" FOREIGN KEY ("attributedPartnerId") REFERENCES "SalesPartner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralAttribution" ADD CONSTRAINT "ReferralAttribution_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientOnboarding" ADD CONSTRAINT "ClientOnboarding_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "SchoolClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientOnboarding" ADD CONSTRAINT "ClientOnboarding_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingTask" ADD CONSTRAINT "OnboardingTask_onboardingId_fkey" FOREIGN KEY ("onboardingId") REFERENCES "ClientOnboarding"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingTask" ADD CONSTRAINT "OnboardingTask_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientActivity" ADD CONSTRAINT "ClientActivity_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "SchoolClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientActivity" ADD CONSTRAINT "ClientActivity_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentActivity" ADD CONSTRAINT "PaymentActivity_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "ClientPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentActivity" ADD CONSTRAINT "PaymentActivity_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolRegistrationActivity" ADD CONSTRAINT "SchoolRegistrationActivity_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "SchoolRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolRegistrationActivity" ADD CONSTRAINT "SchoolRegistrationActivity_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationToken" ADD CONSTRAINT "RegistrationToken_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "SchoolRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationToken" ADD CONSTRAINT "RegistrationToken_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "ClientPayment_transactionReference_normalized_key"
ON "ClientPayment" (lower(btrim("transactionReference")))
WHERE "transactionReference" IS NOT NULL AND btrim("transactionReference") <> '';

ALTER TABLE "SchoolRegistration"
ADD CONSTRAINT "SchoolRegistration_studentCount_nonnegative_check"
CHECK ("studentCount" IS NULL OR "studentCount" >= 0);

ALTER TABLE "SchoolRegistration"
ADD CONSTRAINT "SchoolRegistration_minimumPayment_positive_check"
CHECK ("minimumPaymentAmount" IS NULL OR "minimumPaymentAmount" > 0);

ALTER TABLE "SchoolClient"
ADD CONSTRAINT "SchoolClient_studentCount_positive_check"
CHECK ("studentCount" > 0);

ALTER TABLE "SchoolSubscription"
ADD CONSTRAINT "SchoolSubscription_studentCount_positive_check"
CHECK ("studentCount" > 0);

ALTER TABLE "SchoolSubscription"
ADD CONSTRAINT "SchoolSubscription_amounts_nonnegative_check"
CHECK ("contractAmount" >= 0 AND "taxAmount" >= 0);

ALTER TABLE "ClientPayment"
ADD CONSTRAINT "ClientPayment_amount_positive_check"
CHECK ("amount" > 0);

ALTER TABLE "PaymentEvidence"
ADD CONSTRAINT "PaymentEvidence_fileSize_limit_check"
CHECK ("fileSize" > 0 AND "fileSize" <= 5242880);
