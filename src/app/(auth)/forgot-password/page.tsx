import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center px-5 py-10"
    >
      <section className="w-full max-w-md">
        <Link
          href="/login"
          className="text-secondary hover:text-foreground mb-8 inline-flex items-center gap-2 text-sm"
        >
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to sign in
        </Link>
        <p className="text-primary text-sm font-medium">Account recovery</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Forgot your password?
        </h1>
        <p className="text-secondary mt-3 mb-8 text-sm leading-6">
          Enter your work email and we’ll send a one-time reset link if an
          active account exists.
        </p>
        <ForgotPasswordForm />
      </section>
    </main>
  );
}
