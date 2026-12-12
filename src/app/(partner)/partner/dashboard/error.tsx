"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main
      role="alert"
      className="mx-auto flex min-h-64 max-w-lg flex-col items-center justify-center px-4 text-center"
    >
      <h1 className="text-xl font-semibold">Your dashboard couldn’t load</h1>
      <p className="text-secondary mt-2 text-sm leading-6">
        Please try again. Your account information remains protected.
      </p>
      <Button type="button" className="mt-5" onClick={retry}>
        Try again
      </Button>
    </main>
  );
}
