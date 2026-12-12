"use client";

import { useEffect } from "react";

export function ReferralVisitTracker({
  referralCode,
}: {
  referralCode: string;
}) {
  useEffect(() => {
    void fetch(`/api/referrals/${encodeURIComponent(referralCode)}/visit`, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
  }, [referralCode]);

  return null;
}
