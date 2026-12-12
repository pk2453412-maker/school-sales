import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { LeadForm } from "@/features/leads/components/lead-form";
import { requireUser } from "@/lib/permissions";

export default async function NewPartnerLeadPage() {
  await requireUser("SALES_PARTNER");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Add a school"
        description="Start with the school name, phone number and city. You can fill in more details later."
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
      <LeadForm mode="create" />
    </div>
  );
}
