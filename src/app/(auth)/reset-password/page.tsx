import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center px-5 py-10"
    >
      <section className="w-full max-w-md">
        <p className="text-primary text-sm font-medium">Account recovery</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Create a new password
        </h1>
        <p className="text-secondary mt-3 mb-8 text-sm leading-6">
          Choose a strong password with at least 12 characters.
        </p>
        {token ? (
          <ResetPasswordForm token={token} />
        ) : (
          <div
            role="alert"
            className="space-y-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            <p>
              This reset link is incomplete. Request a new link to continue.
            </p>
            <Link href="/forgot-password" className="font-medium underline">
              Request a reset link
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
