import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { referralCodeSchema } from "@/features/referrals/referral.validation";
import { ReferralEnquiryForm } from "@/features/referrals/components/referral-enquiry-form";
import { ReferralRegistrationCta } from "@/features/referrals/components/referral-registration-cta";
import { ReferralVisitTracker } from "@/features/referrals/components/referral-visit-tracker";
import { getPublicReferralLandingData } from "@/features/referrals/services/referral.service";

export default async function PublicReferralLandingPage({
  params,
}: {
  params: Promise<{ partnerCode: string }>;
}) {
  const { partnerCode } = await params;
  const parsed = referralCodeSchema.safeParse({ referralCode: partnerCode });
  const content = parsed.success
    ? await getPublicReferralLandingData(parsed.data.referralCode)
    : null;
  if (!content) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16">
        <Card className="space-y-2 p-6">
          <h1 className="text-xl font-semibold">
            This referral link is unavailable
          </h1>
          <p className="text-secondary text-sm leading-6">
            Contact ArclivoLabs to request current school ERP information.
          </p>
        </Card>
      </main>
    );
  }

  const productName = content.companyName || "ArclivoLabs School ERP";
  return (
    <main className="bg-background min-h-screen">
      <ReferralVisitTracker referralCode={content.referralCode} />
      <header className="border-border bg-card border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="bg-primary flex size-9 items-center justify-center rounded-lg text-white">
              <GraduationCap className="size-5" aria-hidden="true" />
            </span>
            <span>{productName}</span>
          </Link>
          <ReferralRegistrationCta
            referralCode={content.referralCode}
            className="min-h-11 px-4 text-sm"
          />
        </div>
      </header>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="space-y-6">
          <p className="text-primary text-sm font-semibold">
            School ERP introduction
          </p>
          <h1 className="max-w-3xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            A clearer way to explore school management software.
          </h1>
          <p className="text-secondary max-w-2xl text-lg leading-8">
            ArclivoLabs helps schools evaluate an ERP solution through a guided
            conversation, an approved product demonstration, and a quotation
            prepared for the school&apos;s requirements.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="#request-demo"
              className="bg-primary inline-flex min-h-12 items-center gap-2 rounded-lg px-5 font-medium text-white"
            >
              Request a demonstration
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            <ReferralRegistrationCta
              referralCode={content.referralCode}
              className="border-border bg-card text-foreground hover:bg-muted min-h-12 border px-5"
            />
          </div>
          <p className="text-secondary flex items-center gap-2 text-sm">
            <ShieldCheck className="text-success size-4" aria-hidden="true" />
            No student-level information is requested in this enquiry.
          </p>
        </div>
        <Card className="space-y-4 p-5 sm:p-7">
          <div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-xl">
            <GraduationCap className="size-6" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold">
            Explore with your school team
          </h2>
          <p className="text-secondary leading-6">
            A representative can arrange a discussion and show only the
            demonstration environments currently approved for sharing.
          </p>
          {content.demoEnvironments.length ? (
            <ul className="space-y-2">
              {content.demoEnvironments.map((environment) => (
                <li key={environment.name} className="flex gap-2 text-sm">
                  <CheckCircle2
                    className="text-success mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{environment.name}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary rounded-lg border border-dashed p-3 text-sm">
              Product demonstrations are not currently published. Submit an
              enquiry and the team will confirm availability.
            </p>
          )}
        </Card>
      </section>
      <section className="mx-auto max-w-6xl space-y-6 px-4 py-12">
        <div>
          <p className="text-primary text-sm font-semibold">
            Administrator-approved information
          </p>
          <h2 className="mt-2 text-2xl font-semibold">
            Explore configured school ERP features
          </h2>
          <p className="text-secondary mt-2 max-w-2xl leading-6">
            This list is drawn from features currently included in active
            administrator-managed plans. Availability depends on the final
            approved quotation.
          </p>
        </div>
        {content.approvedFeatures.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {content.approvedFeatures.map((feature) => (
              <li
                key={feature.name}
                className="border-border bg-card rounded-xl border p-4"
              >
                <h3 className="font-semibold">{feature.name}</h3>
                {feature.description && (
                  <p className="text-secondary mt-2 text-sm leading-6">
                    {feature.description}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Card className="border-dashed p-4 text-sm">
            Product features will be shared after administrator approval.
            Request a discussion for current details.
          </Card>
        )}
      </section>
      <section id="request-demo" className="bg-card border-border border-y">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="space-y-3">
            <h2 className="text-2xl font-semibold">
              Request a school discussion
            </h2>
            <p className="text-secondary leading-6">
              Share basic contact information. The team will check for an
              existing school record before creating a new referral lead.
            </p>
            <div className="text-secondary space-y-1 text-sm">
              {content.companyPhone && <p>Phone: {content.companyPhone}</p>}
              {content.companyEmail && <p>Email: {content.companyEmail}</p>}
              {content.companyWebsite && (
                <p>
                  Website:{" "}
                  <a
                    className="text-primary underline"
                    href={content.companyWebsite}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {content.companyWebsite}
                  </a>
                </p>
              )}
              {content.companyAddress && <p>{content.companyAddress}</p>}
              {!content.companyPhone && !content.companyEmail && (
                <p>Official contact details are being configured.</p>
              )}
            </div>
          </div>
          <Card className="p-5 sm:p-6">
            <ReferralEnquiryForm referralCode={content.referralCode} />
          </Card>
        </div>
      </section>
      <section className="mx-auto max-w-6xl space-y-5 px-4 py-12">
        <h2 className="text-2xl font-semibold">Frequently asked questions</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <details className="border-border rounded-xl border p-4">
            <summary className="cursor-pointer font-medium">
              Does registering activate a school account?
            </summary>
            <p className="text-secondary mt-2 text-sm leading-6">
              No. Registration is reviewed first. Payment must be independently
              verified and ERP provisioning confirmed before activation.
            </p>
          </details>
          <details className="border-border rounded-xl border p-4">
            <summary className="cursor-pointer font-medium">
              What information should we provide?
            </summary>
            <p className="text-secondary mt-2 text-sm leading-6">
              Only basic school and contact details are needed to start. Do not
              send student records or banking credentials.
            </p>
          </details>
          <details className="border-border rounded-xl border p-4">
            <summary className="cursor-pointer font-medium">
              Are all displayed features included in every package?
            </summary>
            <p className="text-secondary mt-2 text-sm leading-6">
              No. The approved quotation defines the features, price, and terms
              applicable to your school.
            </p>
          </details>
          <details className="border-border rounded-xl border p-4">
            <summary className="cursor-pointer font-medium">
              How are payments confirmed?
            </summary>
            <p className="text-secondary mt-2 text-sm leading-6">
              A payment report or receipt is not confirmation. An administrator
              verifies actual receipt using authorized company financial
              records.
            </p>
          </details>
        </div>
      </section>
      <footer className="text-secondary mx-auto flex max-w-6xl flex-wrap gap-4 px-4 py-6 text-xs">
        <span>
          Privacy: contact details are used to respond to this request.
        </span>
        <span>No marketing consent is bundled with an enquiry.</span>
        <Link className="text-primary underline" href="/privacy">
          Privacy notice
        </Link>
        <Link className="text-primary underline" href="/terms">
          Registration terms
        </Link>
      </footer>
    </main>
  );
}
