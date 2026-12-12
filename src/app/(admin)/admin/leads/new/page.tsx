import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { LeadForm } from "@/features/leads/components/lead-form";
import { getActiveSalesPartners } from "@/features/leads/services/lead.service";
import { requireAdmin } from "@/lib/permissions";

export default async function NewCompanyLeadPage() {
  await requireAdmin();
  const partners = await getActiveSalesPartners();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Add a company lead"
        description="Create an administrator-provided school lead and optionally assign it to an active partner."
        action={
          <Link
            href="/admin/leads"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to leads
          </Link>
        }
      />
      <LeadForm mode="company" partners={partners} />
    </div>
  );
}
