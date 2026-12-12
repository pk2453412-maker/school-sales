import Link from "next/link";
import { GraduationCap, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { PartnerIllustration } from "@/components/shared/partner-illustration";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/permissions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    passwordReset?: string;
    invitationAccepted?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (user?.status === "ACTIVE")
    redirect(user.role === "ADMIN" ? "/admin/dashboard" : "/partner/dashboard");

  const params = await searchParams;
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-screen lg:grid-cols-[1.08fr_0.92fr]"
    >
      <section className="border-border bg-muted/50 relative hidden overflow-hidden border-r px-10 py-9 lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div
          aria-hidden="true"
          className="login-pattern absolute inset-0 opacity-60"
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="bg-primary flex size-10 items-center justify-center rounded-xl text-white">
            <GraduationCap aria-hidden="true" className="size-5" />
          </div>
          <div>
            <p className="font-semibold tracking-tight">ArclivoLabs</p>
            <p className="text-secondary text-xs">SALES PARTNER PORTAL</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl py-16">
          <PartnerIllustration />
          <p className="text-primary mb-4 text-sm font-medium tracking-[0.16em] uppercase">
            Your work, in one place
          </p>
          <h1 className="max-w-lg text-4xl leading-tight font-semibold tracking-tight xl:text-[2.8rem]">
            Helping schools move forward, together.
          </h1>
          <p className="text-secondary mt-5 max-w-md text-base leading-7">
            A dedicated workspace for ArclivoLabs sales partners to build
            meaningful relationships with schools.
          </p>
        </div>

        <div className="text-secondary relative z-10 flex items-center gap-2 text-sm">
          <ShieldCheck aria-hidden="true" className="size-4" />A secure
          workspace for authorized partners
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-5 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between lg:justify-end">
          <Link href="/login" className="flex items-center gap-2.5 lg:hidden">
            <span className="bg-primary flex size-9 items-center justify-center rounded-lg text-white">
              <GraduationCap aria-hidden="true" className="size-5" />
            </span>
            <span className="font-semibold tracking-tight">
              ArclivoLabs Sales
            </span>
          </Link>
          <ThemeToggle />
        </header>

        <div className="mx-auto flex w-full max-w-[410px] flex-1 flex-col justify-center py-12">
          <div className="mb-8">
            <p className="text-primary text-sm font-medium">Partner portal</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">
              Welcome back
            </h2>
            <p className="text-secondary mt-2 text-sm leading-6">
              Sign in to continue to your workspace.
            </p>
          </div>
          {params.passwordReset === "1" && (
            <p
              role="status"
              className="mb-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
            >
              Your password was updated. Sign in with your new password.
            </p>
          )}
          {params.invitationAccepted === "1" && (
            <p
              role="status"
              className="mb-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
            >
              Your partner account is ready. Sign in to continue.
            </p>
          )}
          <Card className="border-0 bg-transparent p-0 shadow-none">
            <LoginForm />
          </Card>
          <div className="border-border mt-8 border-t pt-6">
            <p className="text-secondary text-center text-sm">
              Need access?{" "}
              <span className="text-foreground font-medium">
                Contact your ArclivoLabs administrator.
              </span>
            </p>
            <p className="text-secondary mt-4 text-center text-sm">
              For assistance, contact your administrator.
            </p>
          </div>
        </div>

        <footer className="text-secondary py-2 text-center text-xs">
          © {new Date().getFullYear()} ArclivoLabs. All rights reserved.
        </footer>
      </section>
    </main>
  );
}
