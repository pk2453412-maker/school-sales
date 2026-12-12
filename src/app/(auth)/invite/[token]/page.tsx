import Link from "next/link";
import { InvitationForm } from "@/components/auth/invitation-form";
import { db } from "@/lib/db";
import { createHash } from "node:crypto";

export default async function InvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const invitation = await db.partnerInvitation.findUnique({
    where: { tokenHash },
    select: { expiresAt: true, usedAt: true },
  });
  const valid = Boolean(
    invitation && !invitation.usedAt && invitation.expiresAt > new Date(),
  );

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center px-5 py-10"
    >
      <section className="w-full max-w-md">
        <p className="text-primary text-sm font-medium">ArclivoLabs Sales</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Join as a sales partner
        </h1>
        <p className="text-secondary mt-3 mb-8 text-sm leading-6">
          Create your account using the details you want to use in the partner
          portal.
        </p>
        {valid ? (
          <InvitationForm token={token} />
        ) : (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            This invitation is invalid, expired, or has already been used.{" "}
            <Link href="/login" className="font-medium underline">
              Return to sign in
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
