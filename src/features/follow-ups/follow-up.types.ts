import type {
  FollowUpStatus,
  FollowUpType,
  LeadPriority,
} from "@prisma/client";

export interface FollowUpListRecord {
  id: string;
  leadId: string;
  title: string;
  followUpType: FollowUpType;
  scheduledAt: Date;
  priority: LeadPriority | null;
  status: FollowUpStatus;
  notes: string | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  updatedAt: Date;
  lead: {
    leadCode: string;
    schoolName: string;
    city: string;
    primaryPhone: string;
    alternatePhone: string | null;
    contactPersonName: string | null;
    contactOptOutAt: Date | null;
    phoneNeedsVerification: boolean;
    email: string | null;
  };
}
