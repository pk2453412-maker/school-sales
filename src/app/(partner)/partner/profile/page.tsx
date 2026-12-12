import Link from "next/link";
import Image from "next/image";
import { GraduationCap, LifeBuoy, ShieldAlert } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { getPartnerPayoutAccounts } from "@/features/payouts/payout.service";
import { PARTNER_NOTIFICATION_TYPES } from "@/features/notifications/notification.constants";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { PushNotificationCard } from "@/components/pwa/push-notification-card";
import { updatePartnerOnboardingAction } from "@/features/partners/actions/partners";
import {
  ChangePasswordForm,
  EditProfileForm,
  NotificationPreferencesForm,
  PayoutAccountForm,
  UploadPhotoForm,
} from "@/features/partners/components/partner-profile-forms";

export default async function PartnerProfilePage() {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const partnerId = user.salesPartner.id;
  const now = new Date();

  const [
    payoutAccounts,
    applicableRules,
    prefRows,
    trainingTotal,
    trainingCompleted,
    openTickets,
  ] = await Promise.all([
    getPartnerPayoutAccounts(partnerId),
    db.commissionRule.findMany({
      where: {
        isActive: true,
        effectiveFrom: { lte: now },
        OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
        AND: [{ OR: [{ partnerId: null }, { partnerId }] }],
      },
      select: {
        id: true,
        name: true,
        rate: true,
        leadSource: true,
        partnerId: true,
        applicablePaymentType: true,
      },
      orderBy: [{ partnerId: "desc" }, { priority: "asc" }],
      take: 10,
    }),
    db.notificationPreference.findMany({
      where: { userId: user.id },
      select: {
        notificationType: true,
        inAppEnabled: true,
        emailEnabled: true,
        pushEnabled: true,
      },
    }),
    db.trainingModule.count({ where: { isPublished: true } }),
    db.trainingProgress.count({
      where: { partnerId, status: "COMPLETED" },
    }),
    db.supportTicket.count({
      where: {
        partnerId,
        status: { in: ["OPEN", "IN_PROGRESS", "WAITING_FOR_PARTNER"] },
      },
    }),
  ]);

  const prefMap = new Map(prefRows.map((p) => [p.notificationType, p]));
  const prefItems = PARTNER_NOTIFICATION_TYPES.map((t) => {
    const saved = prefMap.get(t.key);
    return {
      key: t.key,
      label: t.label,
      inAppEnabled: saved?.inAppEnabled ?? true,
      emailEnabled: saved?.emailEnabled ?? t.defaultEmail,
      pushEnabled: saved?.pushEnabled ?? t.defaultPush,
    };
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Profile"
        description="Manage your partner details, bank payout account, security, notifications, and app installation."
        action={
          <Link
            href="/partner/profile/support"
            className={buttonVariants({ variant: "outline" })}
          >
            <LifeBuoy className="size-4" aria-hidden="true" />
            Support tickets ({openTickets})
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Personal Information */}
          <PageSection title="Personal information">
            <Card className="space-y-5 p-5 sm:p-6">
              <div className="border-border flex flex-wrap items-center gap-4 border-b pb-5">
                {user.salesPartner.profileImage ? (
                  <Image
                    src={`/api/profile/photo/${partnerId}`}
                    alt={user.fullName}
                    width={56}
                    height={56}
                    unoptimized
                    className="size-14 rounded-full object-cover"
                  />
                ) : (
                  <Avatar name={user.fullName} className="size-14 text-base" />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold">
                    {user.fullName}
                  </h2>
                  <p className="text-secondary mt-0.5 truncate text-sm">
                    {user.email} · {user.salesPartner.partnerCode}
                  </p>
                  <p className="text-secondary mt-0.5 text-xs">
                    Joined{" "}
                    {user.salesPartner.joiningDate.toLocaleDateString("en-IN")}
                  </p>
                </div>
                <StatusBadge status={user.status} />
              </div>

              <UploadPhotoForm />

              <div className="border-t pt-4">
                <EditProfileForm
                  defaults={{
                    fullName: user.fullName,
                    phone: user.phone ?? "",
                    city: user.salesPartner.city ?? "",
                    district: user.salesPartner.district ?? "",
                    state: user.salesPartner.state ?? "",
                    marketingOptIn: user.salesPartner.marketingOptIn,
                  }}
                />
              </div>
            </Card>
          </PageSection>

          {/* Bank & UPI Payout Account */}
          <PageSection
            title="Bank & UPI payout details"
            description="Encrypted at rest. Masked in displays and verified by an administrator before payouts."
          >
            <Card id="payout-account" className="space-y-5 p-5 sm:p-6">
              {payoutAccounts.length > 0 && (
                <div className="space-y-2 border-b pb-4">
                  <p className="text-secondary text-xs font-semibold tracking-wide uppercase">
                    Saved payout accounts
                  </p>
                  {payoutAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="border-border flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">
                          {acc.bankName} · {acc.maskedAccountNumber}
                        </p>
                        <p className="text-secondary text-xs">
                          {acc.accountHolderName} · IFSC {acc.ifscCode}
                          {acc.maskedUpiId ? ` · UPI ${acc.maskedUpiId}` : ""}
                        </p>
                        {acc.rejectionReason && (
                          <p className="text-danger mt-1 text-xs">
                            Rejection reason: {acc.rejectionReason}
                          </p>
                        )}
                      </div>
                      <span className="bg-muted rounded-full px-2.5 py-1 text-xs font-medium">
                        {acc.verificationStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <PayoutAccountForm />
            </Card>
          </PageSection>

          {/* Security */}
          <PageSection title="Security">
            <Card className="space-y-4 p-5 sm:p-6">
              <div>
                <h3 className="font-semibold">Change password</h3>
                <p className="text-secondary mt-1 text-xs">
                  Changing your password signs out active sessions on other
                  devices.
                </p>
              </div>
              <ChangePasswordForm />
            </Card>
          </PageSection>

          {/* Notification Preferences */}
          <PageSection title="Notification preferences">
            <Card className="p-5 sm:p-6">
              <NotificationPreferencesForm items={prefItems} />
            </Card>
          </PageSection>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <PageSection title="Install app">
            <InstallAppCard />
          </PageSection>

          <PageSection title="Push notifications">
            <PushNotificationCard />
          </PageSection>

          <PageSection title="Applicable commission rules">
            <Card className="space-y-3 p-4">
              {applicableRules.length ? (
                <ul className="space-y-2 text-sm">
                  {applicableRules.map((rule) => (
                    <li
                      key={rule.id}
                      className="flex items-center justify-between gap-2 border-b pb-2 last:border-b-0 last:pb-0"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {rule.name}
                        </span>
                        <span className="text-secondary block text-xs">
                          {rule.leadSource
                            ? rule.leadSource.replaceAll("_", " ")
                            : "All sources"}{" "}
                          · {rule.applicablePaymentType}
                          {rule.partnerId ? " · Partner-specific" : ""}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums">
                        {rule.rate.toFixed(1)}%
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-secondary text-xs">
                  Commission rules are managed by your administrator. No active
                  rules are published yet.
                </p>
              )}
            </Card>
          </PageSection>

          <PageSection title="Training progress">
            <Card className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <GraduationCap
                  className="text-primary size-5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium">
                    {trainingCompleted} of {trainingTotal} modules completed
                  </p>
                  <p className="text-secondary text-xs">
                    Self-paced product and sales guides
                  </p>
                </div>
              </div>
              <Link
                href="/partner/resources#training"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Open training center
              </Link>
            </Card>
          </PageSection>

          <PageSection title="Appearance">
            <Card className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium">Theme</p>
                <p className="text-secondary mt-1 text-xs">
                  Choose light, dark, or system appearance.
                </p>
              </div>
              <ThemeToggle />
            </Card>
          </PageSection>

          <PageSection title="Help, privacy & account">
            <Card className="space-y-4 p-4">
              <div className="space-y-2 text-xs">
                <p className="text-secondary leading-5">
                  Need help, want to request a personal data correction, or
                  request account closure (while preserving statutory financial
                  audit history)? Submit a support ticket.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/partner/profile/support"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    <LifeBuoy className="size-3.5" aria-hidden="true" />
                    Support tickets
                  </Link>
                  <Link
                    href="/partner/profile/support?category=DATA_CORRECTION"
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    <ShieldAlert className="size-3.5" aria-hidden="true" />
                    Privacy / closure request
                  </Link>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <form action={updatePartnerOnboardingAction}>
                  <input type="hidden" name="actionType" value="reopen" />
                  <button
                    type="submit"
                    className="text-primary text-xs font-medium hover:underline"
                  >
                    Reopen getting-started guide
                  </button>
                </form>
                <SignOutButton />
              </div>
            </Card>
          </PageSection>
        </div>
      </div>
    </div>
  );
}
