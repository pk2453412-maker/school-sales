-- Add lead management without modifying existing records or tables.
CREATE TYPE "LeadSource" AS ENUM (
    'SELF_GENERATED',
    'COMPANY_ASSIGNED',
    'REFERRAL',
    'WEBSITE_ENQUIRY'
);

CREATE TYPE "LeadStatus" AS ENUM (
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'DEMO_SCHEDULED',
    'NEGOTIATION',
    'CLOSED_WON',
    'CLOSED_LOST'
);

CREATE TYPE "LeadPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

CREATE TYPE "LeadActivityType" AS ENUM (
    'LEAD_CREATED',
    'DETAILS_UPDATED',
    'STATUS_CHANGED',
    'NOTE_ADDED',
    'OWNERSHIP_ASSIGNED',
    'OWNERSHIP_REASSIGNED',
    'OWNERSHIP_RELEASED',
    'OWNERSHIP_EXTENDED',
    'DUPLICATE_WARNING_OVERRIDDEN',
    'ARCHIVED',
    'RESTORED'
);

CREATE TYPE "LeadImportStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'COMPLETED',
    'COMPLETED_WITH_ERRORS',
    'FAILED'
);

CREATE TYPE "LeadDuplicateReviewStatus" AS ENUM (
    'OPEN',
    'CONFIRMED_DUPLICATE',
    'SEPARATE_CAMPUS'
);

CREATE SEQUENCE "school_lead_code_seq" AS BIGINT START WITH 1 INCREMENT BY 1;

CREATE TABLE "SchoolLead" (
    "id" TEXT NOT NULL,
    "leadCode" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "normalizedSchoolName" TEXT NOT NULL,
    "schoolType" TEXT,
    "primaryPhone" TEXT NOT NULL,
    "normalizedPhone" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "contactPersonName" TEXT,
    "contactPersonRole" TEXT,
    "email" TEXT,
    "website" TEXT,
    "websiteDomain" TEXT,
    "address" TEXT,
    "normalizedAddress" TEXT,
    "city" TEXT NOT NULL,
    "normalizedCity" TEXT NOT NULL,
    "district" TEXT,
    "state" TEXT,
    "normalizedState" TEXT,
    "pinCode" TEXT,
    "udiseCode" TEXT,
    "studentCount" INTEGER,
    "existingSoftware" TEXT,
    "requirements" TEXT,
    "notes" TEXT,
    "source" "LeadSource" NOT NULL DEFAULT 'SELF_GENERATED',
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "priority" "LeadPriority" NOT NULL DEFAULT 'MEDIUM',
    "assignedPartnerId" TEXT,
    "createdById" TEXT NOT NULL,
    "ownershipStartedAt" TIMESTAMP(3),
    "ownershipExpiresAt" TIMESTAMP(3),
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "SchoolLead_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeadActivity" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "activityType" "LeadActivityType" NOT NULL,
    "description" TEXT NOT NULL,
    "previousStatus" "LeadStatus",
    "newStatus" "LeadStatus",
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadActivity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeadOwnershipHistory" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "previousPartnerId" TEXT,
    "newPartnerId" TEXT,
    "changedById" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadOwnershipHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeadImportJob" (
    "id" TEXT NOT NULL,
    "importedById" TEXT NOT NULL,
    "partnerId" TEXT,
    "originalFileName" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "successfulRows" INTEGER NOT NULL DEFAULT 0,
    "duplicateRows" INTEGER NOT NULL DEFAULT 0,
    "failedRows" INTEGER NOT NULL DEFAULT 0,
    "status" "LeadImportStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "LeadImportJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeadImportError" (
    "id" TEXT NOT NULL,
    "importJobId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "errorCode" TEXT NOT NULL,
    "errorMessage" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadImportError_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeadDuplicateReview" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "schoolName" TEXT NOT NULL,
    "normalizedSchoolName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "normalizedCity" TEXT NOT NULL,
    "state" TEXT,
    "address" TEXT,
    "udiseCode" TEXT,
    "reason" TEXT NOT NULL,
    "status" "LeadDuplicateReviewStatus" NOT NULL DEFAULT 'OPEN',
    "resolutionNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadDuplicateReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SchoolLead_leadCode_key" ON "SchoolLead"("leadCode");
CREATE UNIQUE INDEX "SchoolLead_udiseCode_key" ON "SchoolLead"("udiseCode");
CREATE INDEX "SchoolLead_assignedPartnerId_archivedAt_createdAt_idx"
    ON "SchoolLead"("assignedPartnerId", "archivedAt", "createdAt");
CREATE INDEX "SchoolLead_assignedPartnerId_status_createdAt_idx"
    ON "SchoolLead"("assignedPartnerId", "status", "createdAt");
CREATE INDEX "SchoolLead_status_updatedAt_idx"
    ON "SchoolLead"("status", "updatedAt");
CREATE INDEX "SchoolLead_source_createdAt_idx" ON "SchoolLead"("source", "createdAt");
CREATE INDEX "SchoolLead_normalizedSchoolName_normalizedCity_idx"
    ON "SchoolLead"("normalizedSchoolName", "normalizedCity");
CREATE INDEX "SchoolLead_normalizedSchoolName_normalizedCity_normalizedAddress_idx"
    ON "SchoolLead"("normalizedSchoolName", "normalizedCity", "normalizedAddress");
CREATE INDEX "SchoolLead_normalizedPhone_idx" ON "SchoolLead"("normalizedPhone");
CREATE INDEX "SchoolLead_websiteDomain_idx" ON "SchoolLead"("websiteDomain");
CREATE INDEX "SchoolLead_ownershipExpiresAt_idx" ON "SchoolLead"("ownershipExpiresAt");
CREATE INDEX "SchoolLead_createdAt_idx" ON "SchoolLead"("createdAt");

CREATE INDEX "LeadActivity_leadId_createdAt_idx" ON "LeadActivity"("leadId", "createdAt");
CREATE INDEX "LeadActivity_performedById_createdAt_idx"
    ON "LeadActivity"("performedById", "createdAt");

CREATE INDEX "LeadOwnershipHistory_leadId_createdAt_idx"
    ON "LeadOwnershipHistory"("leadId", "createdAt");
CREATE INDEX "LeadOwnershipHistory_previousPartnerId_createdAt_idx"
    ON "LeadOwnershipHistory"("previousPartnerId", "createdAt");
CREATE INDEX "LeadOwnershipHistory_newPartnerId_createdAt_idx"
    ON "LeadOwnershipHistory"("newPartnerId", "createdAt");

CREATE UNIQUE INDEX "LeadImportJob_requestKey_key" ON "LeadImportJob"("requestKey");
CREATE INDEX "LeadImportJob_importedById_createdAt_idx"
    ON "LeadImportJob"("importedById", "createdAt");
CREATE INDEX "LeadImportJob_partnerId_createdAt_idx"
    ON "LeadImportJob"("partnerId", "createdAt");
CREATE INDEX "LeadImportJob_status_createdAt_idx"
    ON "LeadImportJob"("status", "createdAt");
CREATE UNIQUE INDEX "LeadImportError_importJobId_rowNumber_key"
    ON "LeadImportError"("importJobId", "rowNumber");
CREATE INDEX "LeadImportError_importJobId_createdAt_idx"
    ON "LeadImportError"("importJobId", "createdAt");
CREATE INDEX "LeadDuplicateReview_status_createdAt_idx"
    ON "LeadDuplicateReview"("status", "createdAt");
CREATE INDEX "LeadDuplicateReview_leadId_status_createdAt_idx"
    ON "LeadDuplicateReview"("leadId", "status", "createdAt");
CREATE INDEX "LeadDuplicateReview_requestedById_createdAt_idx"
    ON "LeadDuplicateReview"("requestedById", "createdAt");

ALTER TABLE "SchoolLead"
    ADD CONSTRAINT "SchoolLead_assignedPartnerId_fkey"
    FOREIGN KEY ("assignedPartnerId") REFERENCES "SalesPartner"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SchoolLead"
    ADD CONSTRAINT "SchoolLead_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadActivity"
    ADD CONSTRAINT "LeadActivity_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadActivity"
    ADD CONSTRAINT "LeadActivity_performedById_fkey"
    FOREIGN KEY ("performedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadOwnershipHistory"
    ADD CONSTRAINT "LeadOwnershipHistory_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadOwnershipHistory"
    ADD CONSTRAINT "LeadOwnershipHistory_previousPartnerId_fkey"
    FOREIGN KEY ("previousPartnerId") REFERENCES "SalesPartner"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadOwnershipHistory"
    ADD CONSTRAINT "LeadOwnershipHistory_newPartnerId_fkey"
    FOREIGN KEY ("newPartnerId") REFERENCES "SalesPartner"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadOwnershipHistory"
    ADD CONSTRAINT "LeadOwnershipHistory_changedById_fkey"
    FOREIGN KEY ("changedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadImportJob"
    ADD CONSTRAINT "LeadImportJob_importedById_fkey"
    FOREIGN KEY ("importedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadImportJob"
    ADD CONSTRAINT "LeadImportJob_partnerId_fkey"
    FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadImportError"
    ADD CONSTRAINT "LeadImportError_importJobId_fkey"
    FOREIGN KEY ("importJobId") REFERENCES "LeadImportJob"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadDuplicateReview"
    ADD CONSTRAINT "LeadDuplicateReview_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadDuplicateReview"
    ADD CONSTRAINT "LeadDuplicateReview_requestedById_fkey"
    FOREIGN KEY ("requestedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadDuplicateReview"
    ADD CONSTRAINT "LeadDuplicateReview_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
