import Link from "next/link";
import { GraduationCap, IndianRupee, Share2 } from "lucide-react";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { requireUser } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { Card } from "@/components/ui/card";
import { getOrCreatePartnerReferralLink } from "@/features/referrals/services/referral.service";
import { PartnerResourcesWorkspace } from "@/features/resources/components/partner-resources-client";

const coreTools = [
  {
    title: "Live ERP demo",
    description:
      "Open approved demonstration environments for school walkthroughs.",
    icon: GraduationCap,
    href: "/partner/resources/demo",
  },
  {
    title: "Pricing & calculator",
    description:
      "View active packages and calculate verified estimates for schools.",
    icon: IndianRupee,
    href: "/partner/resources/pricing",
  },
  {
    title: "Referral link & QR",
    description: "Share your tracked school enquiry and registration link.",
    icon: Share2,
    href: "/partner/resources/referral",
  },
];

export default async function PartnerResourcesPage() {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const [resources, trainingModules, progressRows, referralLink, demoEnv] =
    await Promise.all([
      db.salesResource.findMany({
        where: { isPublished: true },
        select: {
          id: true,
          title: true,
          description: true,
          resourceType: true,
          category: true,
          storageKey: true,
          originalFileName: true,
          externalUrl: true,
          content: true,
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      }),
      db.trainingModule.findMany({
        where: { isPublished: true },
        select: {
          id: true,
          title: true,
          description: true,
          videoUrl: true,
          content: true,
          estimatedDuration: true,
          isRequired: true,
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      db.trainingProgress.findMany({
        where: { partnerId: user.salesPartner.id },
        select: { trainingModuleId: true, status: true },
      }),
      getOrCreatePartnerReferralLink(user.salesPartner.id),
      db.demoEnvironment.findFirst({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { demoUrl: true },
      }),
    ]);

  const progressMap = new Map(
    progressRows.map((p) => [p.trainingModuleId, p.status]),
  );
  const { APP_BASE_URL } = getServerEnv();
  const referralUrl = referralLink
    ? new URL(`/r/${referralLink.referralCode}`, APP_BASE_URL).href
    : "";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Resources"
        description="Approved ERP demonstrations, pricing tools, scripts, sales collateral, and training."
      />

      <PageSection title="Core sales tools">
        <div className="grid gap-3 sm:grid-cols-3">
          {coreTools.map(({ title, description, icon: Icon, href }) => (
            <Link
              key={title}
              href={href}
              className="focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
            >
              <Card className="hover:border-primary/40 flex h-full items-start gap-4 p-4 transition-colors sm:p-5">
                <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="text-secondary mt-1 block text-xs leading-5">
                    {description}
                  </span>
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </PageSection>

      <PartnerResourcesWorkspace
        resources={resources}
        trainingModules={trainingModules.map((m) => ({
          ...m,
          progressStatus: progressMap.get(m.id) ?? "NOT_STARTED",
        }))}
        partnerName={user.fullName}
        referralUrl={referralUrl}
        demoUrl={demoEnv?.demoUrl ?? ""}
      />
    </div>
  );
}
