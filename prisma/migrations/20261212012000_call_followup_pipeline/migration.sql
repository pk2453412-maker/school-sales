-- Add auditable calling, communication, and follow-up records.
ALTER TYPE "LeadActivityType" ADD VALUE 'CALL_LOGGED';
ALTER TYPE "LeadActivityType" ADD VALUE 'COMMUNICATION_REPORTED';
ALTER TYPE "LeadActivityType" ADD VALUE 'FOLLOW_UP_SCHEDULED';
ALTER TYPE "LeadActivityType" ADD VALUE 'FOLLOW_UP_RESCHEDULED';
ALTER TYPE "LeadActivityType" ADD VALUE 'FOLLOW_UP_COMPLETED';
ALTER TYPE "LeadActivityType" ADD VALUE 'FOLLOW_UP_CANCELLED';
ALTER TYPE "LeadActivityType" ADD VALUE 'DEMO_REQUESTED';
ALTER TYPE "LeadActivityType" ADD VALUE 'CONTACT_PERMISSION_RESTORED';

CREATE TYPE "CallOutcome" AS ENUM (
    'INTERESTED',
    'NOT_INTERESTED',
    'NO_ANSWER',
    'CALL_BACK_LATER',
    'DEMO_REQUESTED',
    'WRONG_NUMBER',
    'BUSY',
    'CONNECTED',
    'OTHER'
);

CREATE TYPE "CallDirection" AS ENUM ('INBOUND', 'OUTBOUND');
CREATE TYPE "FollowUpType" AS ENUM (
    'CALL',
    'WHATSAPP',
    'EMAIL',
    'SCHOOL_VISIT',
    'DEMO_DISCUSSION',
    'PRICING_DISCUSSION',
    'OTHER'
);
CREATE TYPE "FollowUpStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');
CREATE TYPE "FollowUpHistoryAction" AS ENUM (
    'SCHEDULED',
    'RESCHEDULED',
    'COMPLETED',
    'CANCELLED'
);
CREATE TYPE "CommunicationType" AS ENUM ('WHATSAPP', 'EMAIL', 'IN_PERSON');
CREATE TYPE "CommunicationOutcome" AS ENUM (
    'CONVERSATION_REPORTED',
    'NO_RESPONSE',
    'MESSAGE_SENT',
    'OPTED_OUT',
    'OTHER'
);

ALTER TABLE "SchoolLead"
    ADD COLUMN "contactOptOutAt" TIMESTAMP(3),
    ADD COLUMN "phoneNeedsVerification" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CallLog" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "callOutcome" "CallOutcome" NOT NULL,
    "callDirection" "CallDirection" NOT NULL DEFAULT 'OUTBOUND',
    "contactNumber" TEXT,
    "notes" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CallLog_idempotencyKey_key" UNIQUE ("idempotencyKey")
);

CREATE TABLE "FollowUp" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "followUpType" "FollowUpType" NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "priority" "LeadPriority",
    "status" "FollowUpStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "completedAt" TIMESTAMP(3),
    "completedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FollowUp_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FollowUp_idempotencyKey_key" UNIQUE ("idempotencyKey"),
    CONSTRAINT "FollowUp_completion_fields_check" CHECK (
        ("completedAt" IS NULL) = ("completedById" IS NULL)
        AND (("status" = 'COMPLETED') = ("completedAt" IS NOT NULL))
        AND (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL))
    )
);

CREATE TABLE "FollowUpHistory" (
    "id" TEXT NOT NULL,
    "followUpId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "action" "FollowUpHistoryAction" NOT NULL,
    "previousScheduledAt" TIMESTAMP(3),
    "newScheduledAt" TIMESTAMP(3),
    "previousStatus" "FollowUpStatus",
    "newStatus" "FollowUpStatus",
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FollowUpHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommunicationLog" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "communicationType" "CommunicationType" NOT NULL,
    "communicationOutcome" "CommunicationOutcome" NOT NULL,
    "notes" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunicationLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CommunicationLog_idempotencyKey_key" UNIQUE ("idempotencyKey")
);

CREATE INDEX "CallLog_partnerId_occurredAt_idx" ON "CallLog"("partnerId", "occurredAt");
CREATE INDEX "CallLog_partnerId_callOutcome_occurredAt_idx" ON "CallLog"("partnerId", "callOutcome", "occurredAt");
CREATE INDEX "CallLog_leadId_occurredAt_idx" ON "CallLog"("leadId", "occurredAt");

CREATE INDEX "FollowUp_partnerId_status_scheduledAt_idx" ON "FollowUp"("partnerId", "status", "scheduledAt");
CREATE INDEX "FollowUp_partnerId_completedAt_idx" ON "FollowUp"("partnerId", "completedAt");
CREATE INDEX "FollowUp_leadId_status_scheduledAt_idx" ON "FollowUp"("leadId", "status", "scheduledAt");
CREATE INDEX "FollowUp_createdById_createdAt_idx" ON "FollowUp"("createdById", "createdAt");

CREATE INDEX "FollowUpHistory_followUpId_createdAt_idx" ON "FollowUpHistory"("followUpId", "createdAt");
CREATE INDEX "FollowUpHistory_performedById_createdAt_idx" ON "FollowUpHistory"("performedById", "createdAt");

CREATE INDEX "CommunicationLog_partnerId_occurredAt_idx" ON "CommunicationLog"("partnerId", "occurredAt");
CREATE INDEX "CommunicationLog_leadId_occurredAt_idx" ON "CommunicationLog"("leadId", "occurredAt");
CREATE INDEX "CommunicationLog_partnerId_communicationType_occurredAt_idx" ON "CommunicationLog"("partnerId", "communicationType", "occurredAt");

ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_partnerId_fkey"
    FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_performedById_fkey"
    FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_partnerId_fkey"
    FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_completedById_fkey"
    FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FollowUpHistory" ADD CONSTRAINT "FollowUpHistory_followUpId_fkey"
    FOREIGN KEY ("followUpId") REFERENCES "FollowUp"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FollowUpHistory" ADD CONSTRAINT "FollowUpHistory_performedById_fkey"
    FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CommunicationLog" ADD CONSTRAINT "CommunicationLog_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "SchoolLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommunicationLog" ADD CONSTRAINT "CommunicationLog_partnerId_fkey"
    FOREIGN KEY ("partnerId") REFERENCES "SalesPartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommunicationLog" ADD CONSTRAINT "CommunicationLog_performedById_fkey"
    FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
