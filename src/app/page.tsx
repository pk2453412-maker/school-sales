import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Mail,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AppLogo } from "@/components/shared/app-logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { PublicSchoolEnquiryForm } from "@/components/public/public-enquiry-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/permissions";
import { getQuotationSettings } from "@/features/pricing/pricing.service";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";

export const dynamic = "force-dynamic";

const CORE_MODULES = [
  {
    title: "Admissions & Student Directory",
    description:
      "Structured class-wise admissions, student profiles, document tracking, and academic year promotions.",
    icon: Users,
  },
  {
    title: "Fees & Receipt Ledger",
    description:
      "Configurable fee structures, installment schedules, receipt generation, and dues tracking.",
    icon: CreditCard,
  },
  {
    title: "Attendance & Timetable",
    description:
      "Daily student and staff attendance recording with class timetable and routine scheduling.",
    icon: CalendarCheck,
  },
  {
    title: "Academics & Report Cards",
    description:
      "Exam schedules, marks entry, grade calculation, and structured report card generation.",
    icon: BookOpen,
  },
  {
    title: "Administrative Reports",
    description:
      "Clear operational summaries and exports for principals and school management.",
    icon: FileSpreadsheet,
  },
  {
    title: "Role-Based Access Control",
    description:
      "Dedicated workflows with clear permission separation for school administration, teachers, and staff.",
    icon: ShieldCheck,
  },
];

export default async function HomePage() {
  const [user, company, plans] = await Promise.all([
    getCurrentUser().catch(() => null),
    getQuotationSettings().catch(() => ({
      companyName: "ArclivoLabs",
      companyAddress: "",
      companyPhone: "",
      companyEmail: "",
      companyWebsite: "",
      gstin: "",
      terms: "",
      defaultValidityDays: 15,
      shareLinkValidityDays: 15,
      taxLabel: "Tax",
      taxRate: "0.00",
      partnerDiscountsAllowed: false,
      maxPartnerDiscountPercent: "0.00",
      partnerDiscountApprovalPercent: "0.00",
    })),
    db.pricingPlan
      .findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        take: 4,
        select: {
          id: true,
          name: true,
          description: true,
          pricingType: true,
          currency: true,
          versions: {
            orderBy: { version: "desc" },
            take: 1,
            select: {
              pricePerStudent: true,
              flatSubscriptionPrice: true,
              minimumSubscriptionAmount: true,
              setupFee: true,
              features: {
                orderBy: { sortOrder: "asc" },
                take: 6,
                select: { featureName: true },
              },
            },
          },
        },
      })
      .catch(() => []),
  ]);

  const portalHref =
    user && user.status === "ACTIVE"
      ? user.role === "ADMIN"
        ? "/admin/dashboard"
        : "/partner/dashboard"
      : "/login";

  return (
    <div className="bg-background text-foreground min-h-screen">
      <header className="border-border bg-card/95 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <AppLogo href="/" />
          <nav
            aria-label="Primary public navigation"
            className="hidden items-center gap-6 text-sm md:flex"
          >
            <a
              href="#features"
              className="text-secondary hover:text-foreground font-medium transition-colors"
            >
              ERP Modules
            </a>
            <a
              href="#plans"
              className="text-secondary hover:text-foreground font-medium transition-colors"
            >
              Plans
            </a>
            <a
              href="#enquire"
              className="text-secondary hover:text-foreground font-medium transition-colors"
            >
              Request Demo
            </a>
            <a
              href="#contact"
              className="text-secondary hover:text-foreground font-medium transition-colors"
            >
              Contact
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href={portalHref}
              className="bg-primary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              {user && user.status === "ACTIVE"
                ? "Open Portal"
                : "Partner Login"}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="border-border border-b py-12 sm:py-16 lg:py-20">
          <div className="mx-auto grid max-w-6xl items-start gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-6 lg:col-span-7">
              <Badge className="border-primary/30 bg-primary/5 border">
                {company.companyName || "ArclivoLabs"} School ERP
              </Badge>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
                Practical School Management Software &amp; Partner Operations
                Portal
              </h1>
              <p className="text-secondary max-w-2xl text-base leading-relaxed sm:text-lg">
                Designed for schools that want straightforward management of
                admissions, fees, attendance, examinations, and administration —
                backed by direct onboarding and verified billing workflows.
              </p>

              <div className="flex flex-wrap gap-3">
                <a
                  href="#enquire"
                  className="bg-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium text-white transition-opacity hover:opacity-90"
                >
                  Request a School Demo
                  <ArrowRight className="size-4" />
                </a>
                <Link
                  href={portalHref}
                  className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-lg border px-5 text-sm font-medium transition-colors"
                >
                  {user && user.status === "ACTIVE"
                    ? "Go to Dashboard"
                    : "Sales Partner Login"}
                </Link>
              </div>

              <div className="border-border grid gap-3 border-t pt-6 sm:grid-cols-3">
                <div>
                  <p className="text-foreground text-sm font-semibold">
                    Live Demonstration
                  </p>
                  <p className="text-secondary mt-0.5 text-xs">
                    Guided walkthrough tailored to your school&apos;s workflows
                  </p>
                </div>
                <div>
                  <p className="text-foreground text-sm font-semibold">
                    Verified Proposals
                  </p>
                  <p className="text-secondary mt-0.5 text-xs">
                    Transparent per-student or institutional subscription plans
                  </p>
                </div>
                <div>
                  <p className="text-foreground text-sm font-semibold">
                    Dedicated Onboarding
                  </p>
                  <p className="text-secondary mt-0.5 text-xs">
                    Structured setup reviewed directly by our operations team
                  </p>
                </div>
              </div>
            </div>

            <div id="enquire" className="lg:col-span-5">
              <Card className="p-5 shadow-sm sm:p-6">
                <div className="mb-4 space-y-1">
                  <h2 className="text-lg font-semibold">
                    Book a Demo or Send School Enquiry
                  </h2>
                  <p className="text-secondary text-xs">
                    Share your school contact details and our team will reach
                    out.
                  </p>
                </div>
                <PublicSchoolEnquiryForm />
              </Card>
            </div>
          </div>
        </section>

        <section id="features" className="py-12 sm:py-16">
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Core School ERP Capabilities
              </h2>
              <p className="text-secondary text-sm sm:text-base">
                Focused everyday modules built for Indian schools without
                unnecessary complexity.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CORE_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Card key={mod.title} className="space-y-3 p-5">
                    <span className="bg-primary/10 text-primary inline-flex size-10 items-center justify-center rounded-xl">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold">{mod.title}</h3>
                    <p className="text-secondary text-sm leading-relaxed">
                      {mod.description}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        <section
          id="plans"
          className="border-border bg-muted/30 border-y py-12 sm:py-16"
        >
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  Subscription Plans
                </h2>
                <p className="text-secondary text-sm sm:text-base">
                  Final quotations are prepared according to school size,
                  billing cycle, and selected add-ons.
                </p>
              </div>
              <a
                href="#enquire"
                className="text-primary inline-flex items-center gap-1 text-sm font-medium underline"
              >
                Request custom school quotation
                <ArrowRight className="size-4" />
              </a>
            </div>

            {plans.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {plans.map((plan) => {
                  const latest = plan.versions[0];
                  const rateLabel = latest?.pricePerStudent
                    ? `${formatIndianCurrency(latest.pricePerStudent.toString())}/student`
                    : latest?.flatSubscriptionPrice
                      ? `${formatIndianCurrency(latest.flatSubscriptionPrice.toString())}/plan`
                      : "Custom quote";
                  const features = latest?.features ?? [];
                  return (
                    <Card
                      key={plan.id}
                      className="flex flex-col justify-between p-5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-semibold">{plan.name}</h3>
                          <Badge className="border-border bg-muted text-secondary border">
                            {plan.pricingType.replaceAll("_", " ")}
                          </Badge>
                        </div>
                        <p className="text-primary text-xl font-semibold">
                          {rateLabel}
                        </p>
                        <p className="text-secondary text-sm">
                          {plan.description}
                        </p>
                        {features.length > 0 && (
                          <ul className="space-y-1.5 pt-2 text-xs">
                            {features.map((feat) => (
                              <li
                                key={feat.featureName}
                                className="flex items-start gap-2"
                              >
                                <CheckCircle2 className="text-success mt-0.5 size-3.5 shrink-0" />
                                <span>{feat.featureName}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <a
                        href="#enquire"
                        className="border-border hover:bg-muted mt-5 inline-flex min-h-10 items-center justify-center rounded-lg border px-4 text-sm font-medium transition-colors"
                      >
                        Request Quotation
                      </a>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card className="p-6">
                <p className="text-secondary text-sm">
                  Published pricing plans will appear here once configured by
                  the administrator. Use the enquiry form above to request a
                  tailored estimate for your school.
                </p>
              </Card>
            )}
          </div>
        </section>

        <section id="contact" className="py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Card className="grid gap-6 p-6 sm:p-8 lg:grid-cols-2 lg:items-center">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold sm:text-2xl">
                  Official Contact &amp; Partner Support
                </h2>
                <p className="text-secondary text-sm leading-relaxed">
                  Have a question about an ongoing school registration,
                  quotation, or authorized partner collaboration? Reach out to{" "}
                  {company.companyName || "ArclivoLabs"} directly.
                </p>
              </div>
              <div className="space-y-2.5 text-sm">
                {company.companyEmail ? (
                  <p className="flex items-center gap-2">
                    <Mail className="text-primary size-4 shrink-0" />
                    <a
                      href={`mailto:${company.companyEmail}`}
                      className="text-primary underline"
                    >
                      {company.companyEmail}
                    </a>
                  </p>
                ) : null}
                {company.companyPhone ? (
                  <p className="flex items-center gap-2">
                    <Phone className="text-primary size-4 shrink-0" />
                    <span>{company.companyPhone}</span>
                  </p>
                ) : null}
                {company.companyAddress ? (
                  <p className="text-secondary text-xs">
                    {company.companyAddress}
                  </p>
                ) : null}
                {!company.companyEmail &&
                  !company.companyPhone &&
                  !company.companyAddress && (
                    <p className="text-secondary text-xs">
                      Official contact details can be set under Administrator
                      Settings. Existing partners can also log in to submit a
                      support ticket.
                    </p>
                  )}
              </div>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-border border-t py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs sm:px-6">
          <p className="text-secondary">
            {company.companyName || "ArclivoLabs"} School ERP Sales Partner
            Portal
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/privacy"
              className="text-secondary hover:text-foreground underline"
            >
              Privacy Notice
            </Link>
            <Link
              href="/terms"
              className="text-secondary hover:text-foreground underline"
            >
              Terms
            </Link>
            <Link
              href="/login"
              className="text-secondary hover:text-foreground underline"
            >
              Partner Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
