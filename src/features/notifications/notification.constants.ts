export const PARTNER_NOTIFICATION_TYPES = [
  {
    key: "FOLLOW_UP_DUE",
    label: "Follow-up due",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "FOLLOW_UP_OVERDUE",
    label: "Follow-up overdue",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "DEMO_SCHEDULED",
    label: "Demo scheduled",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "DEMO_REMINDER",
    label: "Demo reminders",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "COMPANY_LEAD_ASSIGNED",
    label: "Company lead assigned",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "LEAD_OWNERSHIP_EXPIRING",
    label: "Lead ownership expiring",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "REFERRAL_ENQUIRY_RECEIVED",
    label: "Referral enquiry received",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "SCHOOL_REGISTRATION_SUBMITTED",
    label: "School registration submitted",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "CLIENT_PAYMENT_VERIFIED",
    label: "Client payment verified",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "CLIENT_CONVERSION_APPROVED",
    label: "Client conversion approved",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "SCHOOL_ACTIVATED",
    label: "School activated",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "COMMISSION_GENERATED",
    label: "Commission generated",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "COMMISSION_APPROVED",
    label: "Commission approved",
    defaultEmail: true,
    defaultPush: true,
  },
  {
    key: "PAYOUT_STATUS_CHANGED",
    label: "Payout status updates",
    defaultEmail: true,
    defaultPush: true,
  },
  {
    key: "SUPPORT_TICKET_REPLY",
    label: "Support ticket replies",
    defaultEmail: true,
    defaultPush: true,
  },
  {
    key: "NEW_ANNOUNCEMENT",
    label: "Announcements",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "SUBSCRIPTION_EXPIRING",
    label: "Client subscription renewals",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "DAILY_PARTNER_SUMMARY",
    label: "Daily task summary",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "WEEKLY_PARTNER_SUMMARY",
    label: "Weekly performance summary",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ACCOUNT_SECURITY_NOTICE",
    label: "Account & payout security notices",
    defaultEmail: true,
    defaultPush: true,
  },
] as const;

export const ADMIN_NOTIFICATION_TYPES = [
  {
    key: "ADMIN_NEW_SCHOOL_REGISTRATION",
    label: "New school registration",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "ADMIN_PAYMENT_VERIFICATION_REQUIRED",
    label: "Payment verification required",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "ADMIN_DUPLICATE_OWNERSHIP_DISPUTE",
    label: "Duplicate ownership dispute",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "ADMIN_NEW_PAYOUT_REQUEST",
    label: "New payout request",
    defaultEmail: false,
    defaultPush: true,
  },
  {
    key: "ADMIN_COMMISSION_APPROVAL_REQUIRED",
    label: "Commission approval required",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ADMIN_SCHOOL_ONBOARDING_PENDING",
    label: "School onboarding pending",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ADMIN_NEW_SUPPORT_TICKET",
    label: "New support ticket",
    defaultEmail: true,
    defaultPush: true,
  },
  {
    key: "ADMIN_SUBSCRIPTION_EXPIRING",
    label: "Subscription expiring",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ADMIN_LEAD_OWNERSHIP_EXPIRED",
    label: "Lead reservation expired",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ADMIN_PAYOUT_ACCOUNT_REVIEW",
    label: "Payout account verification needed",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ADMIN_FAILED_AUTOMATION_JOB",
    label: "Failed automation job",
    defaultEmail: true,
    defaultPush: true,
  },
  {
    key: "ADMIN_SYSTEM_HEALTH_ISSUE",
    label: "System health issues",
    defaultEmail: true,
    defaultPush: true,
  },
  {
    key: "ADMIN_DAILY_SUMMARY",
    label: "Daily business summary",
    defaultEmail: false,
    defaultPush: false,
  },
  {
    key: "ADMIN_WEEKLY_SUMMARY",
    label: "Weekly business summary",
    defaultEmail: false,
    defaultPush: false,
  },
] as const;

export const ALL_NOTIFICATION_TYPE_DEFAULTS = new Map<
  string,
  { label: string; defaultEmail: boolean; defaultPush: boolean }
>(
  [...PARTNER_NOTIFICATION_TYPES, ...ADMIN_NOTIFICATION_TYPES].map((item) => [
    item.key,
    item,
  ]),
);
