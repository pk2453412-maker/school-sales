import type { DemoBookingStatus } from "@prisma/client";
import type { DemoOutcome, DemoType } from "@prisma/client";

export type DemoFilter = "TODAY" | "UPCOMING" | "COMPLETED" | "CANCELLED";

export const DEMO_TYPE_LABELS = {
  ONLINE_MEETING: "Online meeting",
  SCHOOL_VISIT: "School visit",
  PHONE_DEMO: "Phone demo",
} as const;

export const DEMO_ENVIRONMENT_LABELS = {
  SCHOOL_ADMIN_PANEL: "School Admin Panel",
  TEACHER_PORTAL: "Teacher Portal",
  STUDENT_PORTAL: "Student Portal",
  PARENT_PORTAL: "Parent Portal",
  SCHOOL_WEBSITE: "School Website",
} as const;

export const DEMO_OUTCOME_LABELS = {
  INTERESTED: "Interested",
  PRICING_REQUESTED: "Pricing requested",
  REQUIRES_ANOTHER_DEMO: "Another demo requested",
  DECISION_PENDING: "Decision pending",
  NOT_INTERESTED: "Not interested",
  NO_SHOW: "No show",
} as const;

export type DemoBookingView = {
  id: string;
  bookingCode: string;
  leadId: string;
  demoType: DemoType;
  scheduledAt: Date;
  durationMinutes: number;
  contactPerson: string | null;
  meetingUrl: string | null;
  meetingLocation: string | null;
  notes: string | null;
  status: DemoBookingStatus;
  outcome: DemoOutcome | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  updatedAt: Date;
  lead: {
    schoolName: string;
    city: string;
    contactPersonName: string | null;
    contactOptOutAt?: Date | null;
    archivedAt?: Date | null;
    assignedPartnerId?: string | null;
  };
  history: {
    action: string;
    previousScheduledAt: Date | null;
    newScheduledAt: Date | null;
    previousStatus: DemoBookingStatus | null;
    newStatus: DemoBookingStatus | null;
    notes: string | null;
    createdAt: Date;
    performedBy: { fullName: string };
  }[];
};

export function getDemoStatusLabel(status: DemoBookingStatus) {
  return status === "SCHEDULED"
    ? "Scheduled"
    : status === "COMPLETED"
      ? "Completed"
      : status === "CANCELLED"
        ? "Cancelled"
        : "No show";
}
