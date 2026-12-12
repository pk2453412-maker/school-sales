export type LeadDuplicateResult =
  | { kind: "none" }
  | { kind: "own"; leadId: string; leadCode: string }
  | { kind: "confirmed" }
  | {
      kind: "possible";
      ownLead?: { leadId: string; leadCode: string };
    };

interface DuplicateMatch {
  id: string;
  leadCode: string;
  assignedPartnerId: string | null;
}

export function classifyLeadDuplicates(
  exactMatches: DuplicateMatch[],
  possibleMatches: DuplicateMatch[],
  partnerId: string,
): LeadDuplicateResult {
  const ownExactMatch = exactMatches.find(
    (match) => match.assignedPartnerId === partnerId,
  );
  if (ownExactMatch) {
    return {
      kind: "own",
      leadId: ownExactMatch.id,
      leadCode: ownExactMatch.leadCode,
    };
  }
  if (exactMatches.length) return { kind: "confirmed" };

  const ownPossibleMatch = possibleMatches.find(
    (match) => match.assignedPartnerId === partnerId,
  );
  return possibleMatches.length
    ? {
        kind: "possible",
        ...(ownPossibleMatch
          ? {
              ownLead: {
                leadId: ownPossibleMatch.id,
                leadCode: ownPossibleMatch.leadCode,
              },
            }
          : {}),
      }
    : { kind: "none" };
}
