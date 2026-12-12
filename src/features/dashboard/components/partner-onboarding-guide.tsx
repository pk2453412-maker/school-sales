import Link from "next/link";
import { CheckCircle2, Circle, Compass, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { updatePartnerOnboardingAction } from "@/features/partners/actions/partners";
import type { PartnerDashboardProfile } from "@/features/dashboard/dashboard.types";

const STEPS = [
  {
    step: 1,
    title: "Complete your profile",
    description:
      "Verify your phone number, territory, and payout bank details.",
    href: "/partner/profile",
  },
  {
    step: 2,
    title: "Understand the School ERP product",
    description: "Review training modules, scripts, and approved features.",
    href: "/partner/resources",
  },
  {
    step: 3,
    title: "Explore the live demonstration",
    description:
      "Familiarize yourself with the administrator-approved ERP demo.",
    href: "/partner/resources/demo",
  },
  {
    step: 4,
    title: "Add your first school",
    description:
      "Add a school with name, phone number, and city (duplicate-checked).",
    href: "/partner/leads/new",
  },
  {
    step: 5,
    title: "Contact the school and schedule a demo",
    description: "Log your call outcome and book a live walkthrough.",
    href: "/partner/leads/demos?new=1",
  },
  {
    step: 6,
    title: "Generate a quotation and acquire the client",
    description:
      "Calculate pricing, issue an official PDF quote, and track registration.",
    href: "/partner/leads/quotations/new",
  },
  {
    step: 7,
    title: "Track commission and earnings",
    description: "Monitor verified payments, approvals, and payout requests.",
    href: "/partner/earnings",
  },
];

export function PartnerOnboardingGuide({
  partner,
}: {
  partner: PartnerDashboardProfile;
}) {
  if (partner.onboardingCompletedAt || partner.onboardingDismissedAt) {
    return null;
  }

  return (
    <Card className="border-primary/25 bg-card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
            <Compass className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold">
              Getting started with ArclivoLabs Sales
            </h2>
            <p className="text-secondary mt-1 max-w-2xl text-sm leading-5">
              Independent partners primarily generate and follow up with their
              own school leads; company-assigned leads are optional and not
              guaranteed.
            </p>
          </div>
        </div>
        <form action={updatePartnerOnboardingAction}>
          <input type="hidden" name="actionType" value="skip" />
          <Button type="submit" variant="ghost" size="sm">
            Skip guide
          </Button>
        </form>
      </div>

      <div className="bg-muted/60 border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="text-primary size-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            <strong>Commercial terms:</strong> Commissions accrue strictly on
            administrator-verified, non-reversed school payments under active
            commission rules. You can review or reopen this guide anytime in{" "}
            <Link href="/partner/profile" className="text-primary underline">
              Profile
            </Link>
            .
          </span>
        </div>
      </div>

      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {STEPS.map((item) => {
          const done =
            (item.step === 1 && partner.hasProfileLocation) ||
            (item.step === 4 && partner.hasLeads);
          return (
            <li key={item.step}>
              <Link
                href={item.href}
                className="border-border hover:border-primary/40 flex h-full items-start gap-2.5 rounded-lg border p-3 transition-colors"
              >
                {done ? (
                  <CheckCircle2
                    className="text-success mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="text-secondary mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold">
                    Step {item.step}: {item.title}
                  </p>
                  <p className="text-secondary mt-1 text-xs leading-4">
                    {item.description}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <form action={updatePartnerOnboardingAction}>
          <input type="hidden" name="actionType" value="complete" />
          <Button type="submit" size="sm">
            Acknowledge terms &amp; mark guide complete
          </Button>
        </form>
      </div>
    </Card>
  );
}
