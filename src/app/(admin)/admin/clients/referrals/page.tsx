import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ClientAdminNavigation } from "@/features/clients/components/client-admin-navigation";
import { AdminReferralLinkCard } from "@/features/referrals/components/admin-referral-link-card";
import { getAdminReferralLinks } from "@/features/referrals/services/referral.service";
import { requireUser } from "@/lib/permissions";

export default async function AdminReferralLinksPage() {
  await requireUser("ADMIN");
  const links = await getAdminReferralLinks();
  return (
    <div className="space-y-7">
      <PageHeader
        title="Referral links"
        description="Deactivate or restore partner referral links without deleting their historical visit or attribution records."
      />
      <ClientAdminNavigation />
      {links.length ? (
        <div className="grid gap-3">
          {links.map((link) => (
            <AdminReferralLinkCard key={link.id} link={link} />
          ))}
        </div>
      ) : (
        <Card className="text-secondary p-5 text-sm">
          No referral links have been generated yet.
        </Card>
      )}
    </div>
  );
}
