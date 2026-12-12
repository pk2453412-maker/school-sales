import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";

export default async function RegistrationSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; statusToken?: string }>;
}) {
  const query = await searchParams;
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Card className="space-y-4 p-6 sm:p-8">
        <CheckCircle2 className="text-success size-9" aria-hidden="true" />
        <h1 className="text-2xl font-semibold">
          Your school registration has been submitted.
        </h1>
        {query.reference && (
          <p className="text-secondary">
            Registration reference:{" "}
            <span className="text-foreground font-mono font-semibold">
              {query.reference}
            </span>
          </p>
        )}
        <p className="text-secondary leading-6">
          Our team will review your school details and guide you through the
          next steps. A registration submission does not activate a subscription
          or confirm a payment.
        </p>
        {query.statusToken &&
          /^[A-Za-z0-9_-]{40,60}$/.test(query.statusToken) && (
            <Link
              href={`/school/registration/status/${encodeURIComponent(query.statusToken)}`}
              className="bg-primary inline-flex min-h-11 items-center justify-center rounded-lg px-4 font-medium text-white"
            >
              View registration status
            </Link>
          )}
      </Card>
    </main>
  );
}
