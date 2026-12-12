import type { AccountStatus } from "@prisma/client";
import type { FollowUpListRecord } from "@/features/follow-ups/follow-up.types";

export type DashboardModuleStatus =
  "available" | "empty" | "not_implemented" | "temporary_failure";

export type DashboardModule<T> =
  | { status: "available"; data: T }
  | { status: "empty"; data: T }
  | { status: "not_implemented"; message: string }
  | { status: "temporary_failure"; message: string };

export interface PartnerDashboardProfile {
  fullName: string;
  firstName: string;
  partnerCode: string | null;
  accountStatus: AccountStatus;
  businessTimezone: string;
  greeting: string;
  dateLabel: string;
  onboardingCompletedAt: string | null;
  onboardingDismissedAt: string | null;
  termsAcceptedAt: string | null;
  hasLeads: boolean;
  hasProfileLocation: boolean;
}

export type DecimalAmount = string;

export interface EarningsOverview {
  currency: "INR";
  totalEarned: DecimalAmount;
  approvedUnpaid: DecimalAmount;
  paid: DecimalAmount;
  awaitingApproval: DecimalAmount;
}

export interface DashboardStatistics {
  totalLeads: DashboardModule<number>;
  interestedSchools: DashboardModule<number>;
  todaysFollowUps: DashboardModule<number>;
  closedDeals: DashboardModule<number>;
}

export type DashboardTask = FollowUpListRecord;

export interface SalesActivityAnalytics {
  todaysFollowUps: number;
  callsLoggedToday: number;
  callsLoggedThisWeek: number;
  schoolsContactedToday: number;
  successfulConversationsToday: number;
  interestedCallsToday: number;
  completedFollowUpsToday: number;
  overdueFollowUps: number;
  upcomingFollowUps: number;
  upcomingDemos: number;
}

export type PerformanceRange = "last_7_days" | "last_30_days" | "this_month";

export interface PerformancePoint {
  date: string;
  leads: number;
  interested: number;
  closedDeals: number | null;
}

export interface SalesPerformanceData {
  asOfDate: string;
  points: PerformancePoint[];
}

export type PipelineStageKey =
  | "new"
  | "contacted"
  | "interested"
  | "demo_scheduled"
  | "negotiation"
  | "closed_won"
  | "closed_lost";

export interface PipelineStage {
  key: PipelineStageKey;
  label: string;
  count: number;
}

export interface SalesPipelineData {
  total: number;
  stages: PipelineStage[];
}

export interface MonthlyTargetData {
  target: number;
  converted: number;
  remaining: number;
  progressPercent: number;
  remainingDays: number;
}

export type SalesActivityAction =
  | "LEAD_CREATED"
  | "LEAD_DETAILS_UPDATED"
  | "LEAD_STATUS_CHANGED"
  | "LEAD_NOTE_ADDED"
  | "LEAD_OWNERSHIP_CHANGED"
  | "LEAD_CONTACTED"
  | "LEAD_CALL_LOGGED"
  | "LEAD_COMMUNICATION_REPORTED"
  | "FOLLOW_UP_SCHEDULED"
  | "FOLLOW_UP_COMPLETED"
  | "FOLLOW_UP_CANCELLED"
  | "DEMO_SCHEDULED"
  | "DEMO_COMPLETED"
  | "DEMO_CANCELLED"
  | "QUOTATION_CREATED"
  | "QUOTATION_ISSUED"
  | "QUOTATION_SHARED"
  | "QUOTATION_ACCEPTANCE_REPORTED"
  | "QUOTATION_CANCELLED"
  | "REFERRAL_ENQUIRY"
  | "CLIENT_REGISTRATION_SUBMITTED"
  | "CLIENT_CONVERTED"
  | "PAYMENT_REPORTED"
  | "PAYMENT_VERIFIED"
  | "PAYMENT_REVERSED"
  | "DEAL_CLOSED"
  | "COMMISSION_APPROVED"
  | "COMMISSION_PAID"
  | "COMMISSION_GENERATED"
  | "COMMISSION_ADJUSTED"
  | "OWNERSHIP_EXPIRED_FLAGGED";

export interface RecentActivityItem {
  id: string;
  action: SalesActivityAction;
  summary: string;
  entityLabel: string | null;
  createdAt: string;
}

export interface DashboardAnnouncement {
  id: string;
  title: string;
  message: string;
  priority?: string;
  publishedAt: string;
}

export interface DashboardDataAvailability {
  partner: DashboardModuleStatus;
  businessTimezone: DashboardModuleStatus;
  earnings: DashboardModuleStatus;
  statistics: {
    totalLeads: DashboardModuleStatus;
    interestedSchools: DashboardModuleStatus;
    todaysFollowUps: DashboardModuleStatus;
    closedDeals: DashboardModuleStatus;
  };
  tasks: DashboardModuleStatus;
  performance: DashboardModuleStatus;
  pipeline: DashboardModuleStatus;
  salesActivity: DashboardModuleStatus;
  targets: DashboardModuleStatus;
  recentActivity: DashboardModuleStatus;
  announcements: DashboardModuleStatus;
}

export interface PartnerDashboardData {
  partner: DashboardModule<PartnerDashboardProfile>;
  earnings: DashboardModule<EarningsOverview>;
  statistics: DashboardStatistics;
  tasks: DashboardModule<DashboardTask[]>;
  salesActivity: DashboardModule<SalesActivityAnalytics>;
  performance: DashboardModule<SalesPerformanceData>;
  pipeline: DashboardModule<SalesPipelineData>;
  targets: DashboardModule<MonthlyTargetData>;
  recentActivity: DashboardModule<RecentActivityItem[]>;
  announcements: DashboardModule<DashboardAnnouncement[]>;
  dataAvailability: DashboardDataAvailability;
}
