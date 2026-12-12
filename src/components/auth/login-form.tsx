"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Eye, EyeOff } from "lucide-react";
import { loginSchema } from "@/validations/auth";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  async function onSubmit(values: LoginValues) {
    setSubmitting(true);
    setAuthError("");
    try {
      const result = await signIn("credentials", {
        email: values.email,
        password: values.password,
        rememberMe: String(values.rememberMe),
        redirect: false,
      });
      if (!result || result.error) {
        setAuthError(
          "The email or password is incorrect, or this account cannot sign in.",
        );
        return;
      }
      const sessionRes = await fetch("/api/auth/session", {
        cache: "no-store",
      });
      const session = sessionRes.ok
        ? ((await sessionRes.json()) as { user?: { role?: string } })
        : null;
      const target =
        session?.user?.role === "ADMIN"
          ? "/admin/dashboard"
          : session?.user?.role === "SALES_PARTNER"
            ? "/partner/dashboard"
            : "/login";
      window.location.assign(target);
      router.refresh();
    } catch {
      setAuthError("Unable to sign in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="space-y-2">
        <Label htmlFor="email">Work email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@school.org"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p id="email-error" className="text-sm text-red-600">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link
            href="/forgot-password"
            className="text-primary text-sm font-medium hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            className="pr-12"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "password-error" : undefined}
            {...register("password")}
          />
          <button
            type="button"
            className="text-secondary hover:text-foreground focus-visible:ring-primary absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center focus-visible:ring-2 focus-visible:outline-none"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
          >
            {visible ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        </div>
        {errors.password && (
          <p id="password-error" className="text-sm text-red-600">
            {errors.password.message}
          </p>
        )}
      </div>

      <label className="text-secondary flex min-h-8 cursor-pointer items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          className="border-border accent-primary focus-visible:ring-primary size-4 rounded focus-visible:ring-2 focus-visible:outline-none"
          {...register("rememberMe")}
        />
        Keep me signed in for 30 days
      </label>

      {authError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {authError}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting && <LoadingSpinner label="Signing in" />}
        {submitting ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
