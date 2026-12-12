import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { LeadImport } from "@/features/leads/components/lead-import";
import { requireUser } from "@/lib/permissions";

export default async function PartnerLeadImportPage() {
  await requireUser("SALES_PARTNER");
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Import school leads"
        description="Import a CSV contact list. Existing records will not be overwritten."
        action={
          <Link
            href="/partner/leads"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to leads
          </Link>
        }
      />
      <LeadImport />
    </div>
  );
}
