import { NextResponse } from "next/server";
import { referralCodeSchema } from "@/features/referrals/referral.validation";
import { recordReferralVisit } from "@/features/referrals/services/referral.service";
import { consumePublicRateLimit } from "@/lib/public-rate-limit";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const parsed = referralCodeSchema.safeParse({ referralCode: code });
  if (!parsed.success) return new NextResponse(null, { status: 404 });
  if (!(await consumePublicRateLimit("referral-visit", 120))) {
    return new NextResponse(null, { status: 429 });
  }
  await recordReferralVisit(parsed.data.referralCode);
  return new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}
