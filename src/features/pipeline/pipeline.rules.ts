import type { CallOutcome, LeadStatus } from "@prisma/client";

const PARTNER_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  NEW: ["CONTACTED", "INTERESTED", "CLOSED_LOST"],
  CONTACTED: ["INTERESTED", "CLOSED_LOST"],
  INTERESTED: ["NEGOTIATION", "CLOSED_LOST"],
  DEMO_SCHEDULED: ["NEGOTIATION", "CLOSED_LOST"],
  NEGOTIATION: ["CLOSED_LOST"],
  CLOSED_WON: [],
  CLOSED_LOST: [],
};

export function getPartnerLeadTransitions(
  status: LeadStatus,
): readonly LeadStatus[] {
  return PARTNER_TRANSITIONS[status];
}

export function isValidPartnerLeadTransition(
  current: LeadStatus,
  next: LeadStatus,
): boolean {
  return PARTNER_TRANSITIONS[current].includes(next);
}

export function getCallOutcomeLeadStatus(
  current: LeadStatus,
  outcome: CallOutcome,
  confirmNotInterested: boolean,
): LeadStatus | null {
  let next: LeadStatus | null = null;
  switch (outcome) {
    case "CONNECTED":
      if (current === "NEW") next = "CONTACTED";
      break;
    case "INTERESTED":
    case "DEMO_REQUESTED":
      if (current === "NEW" || current === "CONTACTED") next = "INTERESTED";
      break;
    case "NOT_INTERESTED":
      if (confirmNotInterested) next = "CLOSED_LOST";
      break;
    default:
      break;
  }
  return next && isValidPartnerLeadTransition(current, next) ? next : null;
}

export function getLeadStatusAfterDemoSchedule(
  current: LeadStatus,
): LeadStatus | null {
  if (
    current === "NEW" ||
    current === "CONTACTED" ||
    current === "INTERESTED"
  ) {
    return "DEMO_SCHEDULED";
  }
  if (current === "DEMO_SCHEDULED" || current === "NEGOTIATION") {
    return current;
  }
  return null;
}

export function getLeadStatusAfterDemoCompletion(
  current: LeadStatus,
  outcome:
    | "INTERESTED"
    | "PRICING_REQUESTED"
    | "REQUIRES_ANOTHER_DEMO"
    | "DECISION_PENDING"
    | "NOT_INTERESTED"
    | "NO_SHOW",
  hasAnotherScheduledDemo: boolean,
  confirmNotInterested: boolean,
): LeadStatus | null {
  if (outcome === "NOT_INTERESTED") {
    return confirmNotInterested &&
      isValidPartnerLeadTransition(current, "CLOSED_LOST")
      ? "CLOSED_LOST"
      : current === "DEMO_SCHEDULED" && !hasAnotherScheduledDemo
        ? "INTERESTED"
        : null;
  }
  if (
    outcome === "INTERESTED" ||
    outcome === "PRICING_REQUESTED" ||
    outcome === "DECISION_PENDING"
  ) {
    if (current === "DEMO_SCHEDULED" || current === "INTERESTED") {
      return "NEGOTIATION";
    }
    return null;
  }
  if (
    (outcome === "REQUIRES_ANOTHER_DEMO" || outcome === "NO_SHOW") &&
    current === "DEMO_SCHEDULED" &&
    !hasAnotherScheduledDemo
  ) {
    return "INTERESTED";
  }
  return null;
}

export function getLeadStatusAfterDemoCancellation(
  current: LeadStatus,
  hasAnotherScheduledDemo: boolean,
): LeadStatus | null {
  return current === "DEMO_SCHEDULED" && !hasAnotherScheduledDemo
    ? "INTERESTED"
    : null;
}
