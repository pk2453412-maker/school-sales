import Link from "next/link";
import { ArrowLeft, FilePlus2, MapPin } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { getPartnerDemoLeadOptions } from "@/features/demos/demo.service";
import { requireUser } from "@/lib/permissions";

export default async function ChooseQuotationLeadPage() {
  await requireUser("SALES_PARTNER");
  const leads = await getPartnerDemoLeadOptions();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Create a quotation"
        description="First choose a school assigned to your partner account."
        action={
          <Link
            href="/partner/leads"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            My leads
          </Link>
        }
      />
      {leads.length ? (
        <div className="space-y-2">
          {leads.map((lead) => (
            <Link
              key={lead.id}
              href={`/partner/leads/${lead.id}/quotations/new`}
              className="focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
            >
              <Card className="hover:border-primary/40 flex min-h-20 items-center gap-3 p-4 transition-colors sm:p-5">
                <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <FilePlus2 className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {lead.schoolName}
                  </span>
                  <span className="text-secondary mt-1 flex items-center gap-1.5 text-sm">
                    <MapPin className="size-4" aria-hidden="true" />
                    {lead.city}
                  </span>
                </span>
                <span className="text-secondary text-sm">
                  {lead.status.replaceAll("_", " ").toLowerCase()}
                </span>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No eligible schools found"
          description="You can create quotations only for active schools assigned to you that have not opted out of contact."
        />
      )}
    </div>
  );
}
