import type { CallOutcome } from "@prisma/client";

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  INTERESTED: "Interested",
  NOT_INTERESTED: "Not interested",
  NO_ANSWER: "No answer",
  CALL_BACK_LATER: "Call back later",
  DEMO_REQUESTED: "Demo requested",
  WRONG_NUMBER: "Wrong number",
  BUSY: "Busy",
  CONNECTED: "Connected",
  OTHER: "Other",
};

export const COMMON_CALL_OUTCOMES = [
  "INTERESTED",
  "NOT_INTERESTED",
  "NO_ANSWER",
  "CALL_BACK_LATER",
  "DEMO_REQUESTED",
  "WRONG_NUMBER",
] as const satisfies readonly CallOutcome[];

export const CALL_OUTCOME_FOLLOW_UP: Partial<
  Record<CallOutcome, { days: number; type: "CALL" | "DEMO_DISCUSSION" }>
> = {
  INTERESTED: { days: 3, type: "CALL" },
  NO_ANSWER: { days: 1, type: "CALL" },
  CALL_BACK_LATER: { days: 1, type: "CALL" },
  DEMO_REQUESTED: { days: 1, type: "DEMO_DISCUSSION" },
  BUSY: { days: 1, type: "CALL" },
};
