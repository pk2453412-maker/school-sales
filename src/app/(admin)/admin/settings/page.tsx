import Link from "next/link";
import {
  ArrowUpRight,
  Cpu,
  FileText,
  IndianRupee,
  LifeBuoy,
  Megaphone,
  Percent,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { PushNotificationCard } from "@/components/pwa/push-notification-card";
import {
  ChangePasswordForm,
  NotificationPreferencesForm,
} from "@/features/partners/components/partner-profile-forms";
import { AdminSystemSettingsForm } from "@/features/settings/components/admin-system-settings-form";
import { ADMIN_NOTIFICATION_TYPES } from "@/features/notifications/notification.constants";
import { db } from "@/lib/db";
import { getIntegrationStatus } from "@/lib/env";
import { requireUser } from "@/lib/permissions";
import { checkPrivateStorageWritable } from "@/lib/storage";

function SettingsLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: typeof FileText;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="border-border bg-card hover:bg-muted focus-visible:ring-primary flex min-h-16 items-center gap-3 rounded-xl border p-3 focus-visible:ring-2 focus-visible:outline-none"
    >
      <Icon className="text-primary size-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-secondary mt-1 block text-xs">{description}</span>
      </span>
      <ArrowUpRight className="text-secondary size-4" aria-hidden="true" />
    </Link>
  );
}

export default async function AdminSettingsPage() {
  const user = await requireUser("ADMIN");

  const [settingsRows, prefRows, storageOk] = await Promise.all([
    db.systemSetting.findMany({
      where: {
        key: {
          in: [
            "business.timezone",
            "leads.ownershipDays",
            "referral.attributionWindowDays",
            "leads.maxImportRows",
            "leads.maxImportFileBytes",
            "payments.allowedMethods",
            "payments.instructions",
          ],
        },
      },
    }),
    db.notificationPreference.findMany({
      where: { userId: user.id },
    }),
    checkPrivateStorageWritable(),
  ]);

  const settingMap = new Map(settingsRows.map((s) => [s.key, s.value]));
  const tzVal = settingMap.get("business.timezone");
  const ownVal = settingMap.get("leads.ownershipDays");
  const refVal = settingMap.get("referral.attributionWindowDays");
  const rowsVal = settingMap.get("leads.maxImportRows");
  const bytesVal = settingMap.get("leads.maxImportFileBytes");
  const methodsVal = settingMap.get("payments.allowedMethods");
  const instructionsVal = settingMap.get("payments.instructions");

  const prefMap = new Map(prefRows.map((p) => [p.notificationType, p]));
  const notificationItems = ADMIN_NOTIFICATION_TYPES.map((t) => {
    const existing = prefMap.get(t.key);
    return {
      key: t.key,
      label: t.label,
      inAppEnabled: existing ? existing.inAppEnabled : true,
      emailEnabled: existing ? existing.emailEnabled : t.defaultEmail,
      pushEnabled: existing ? existing.pushEnabled : t.defaultPush,
    };
  });

  const integrations = getIntegrationStatus();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Settings & System Administration"
        description="Configure operational policies, commercial defaults, integrations, security, notifications, and application preferences."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Administrator Profile */}
          <PageSection title="Administrator Profile">
            <Card className="p-5 sm:p-6">
              <div className="border-border flex items-center gap-4 border-b pb-5">
                <Avatar name={user.fullName} className="size-14 text-base" />
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{user.fullName}</h2>
                  <p className="text-secondary mt-1 truncate text-sm">
                    {user.email}
                  </p>
                </div>
              </div>
              <dl className="grid gap-5 pt-5 sm:grid-cols-2">
                <div>
                  <dt className="text-secondary text-xs">Account role</dt>
                  <dd className="mt-1 text-sm font-medium">Administrator</dd>
                </div>
                <div>
                  <dt className="text-secondary text-xs">Account status</dt>
                  <dd className="mt-1">
                    <StatusBadge status={user.status} />
                  </dd>
                </div>
              </dl>
            </Card>
          </PageSection>

          {/* Operational Policies & Limits */}
          <AdminSystemSettingsForm
            initial={{
              timezone: typeof tzVal === "string" ? tzVal : "Asia/Kolkata",
              ownershipDays: typeof ownVal === "number" ? ownVal : 30,
              attributionWindowDays: typeof refVal === "number" ? refVal : 30,
              maxImportRows: typeof rowsVal === "number" ? rowsVal : 500,
              maxImportFileKb:
                typeof bytesVal === "number"
                  ? Math.round(bytesVal / 1024)
                  : 2048,
              paymentInstructions:
                typeof instructionsVal === "string" ? instructionsVal : "",
              allowedPaymentMethods: Array.isArray(methodsVal)
                ? methodsVal.filter((m): m is string => typeof m === "string")
                : ["UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"],
            }}
          />

          {/* Integration & Environment Readiness (Secrets Never Exposed) */}
          <PageSection title="Server & Integration Readiness">
            <Card className="divide-border divide-y p-4 text-sm">
              {[
                {
                  name: "Private File Storage",
                  ready: storageOk,
                  hint: "Used for payment receipts, quotation PDFs, brochures, and support files.",
                },
                {
                  name: "Encryption Key (AES-256-GCM)",
                  ready: integrations.encryptionConfigured,
                  hint: "Required for encrypting partner bank account numbers and UPI IDs (ENCRYPTION_KEY).",
                },
                {
                  name: "SMTP Transactional Email",
                  ready: integrations.smtpConfigured,
                  hint: "Optional email delivery for invitations, password resets, payouts, and reports (SMTP_HOST + EMAIL_FROM).",
                },
                {
                  name: "Web Push (VAPID)",
                  ready: integrations.webPushConfigured,
                  hint: "Optional browser push alerts (VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY).",
                },
                {
                  name: "Separate School ERP API",
                  ready: integrations.schoolErpConfigured,
                  hint: "When unconfigured, school provisioning uses the manual onboarding workflow safely.",
                },
                {
                  name: "Off-Server / Dedicated Backup Dir",
                  ready: integrations.backupDirConfigured,
                  hint: "Configure BACKUP_DIR and external off-server sync for disaster recovery.",
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-1"
                >
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-secondary text-xs">{item.hint}</p>
                  </div>
                  <Badge
                    className={
                      item.ready
                        ? "bg-success/10 text-success"
                        : "bg-warning/10 text-warning"
                    }
                  >
                    {item.ready ? "Configured" : "Requires Setup"}
                  </Badge>
                </div>
              ))}
            </Card>
          </PageSection>

          {/* Security & Notifications */}
          <PageSection title="Password & Security">
            <Card className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="text-primary size-4" />
                <p className="text-secondary text-xs">
                  Changing your password invalidates existing sessions on other
                  devices.
                </p>
              </div>
              <ChangePasswordForm />
            </Card>
          </PageSection>

          <PageSection title="Administrator Notification Preferences">
            <Card className="p-5">
              <NotificationPreferencesForm items={notificationItems} />
            </Card>
          </PageSection>
        </div>

        {/* Sidebar Links & App Preferences */}
        <div className="min-w-0 space-y-6">
          <PageSection title="Business & Operations Sections">
            <div className="space-y-2">
              <SettingsLink
                href="/admin/settings/pricing"
                icon={IndianRupee}
                title="Pricing Packages"
                description="Manage effective-dated plans and optional add-ons."
              />
              <SettingsLink
                href="/admin/settings/quotation"
                icon={FileText}
                title="Branding & Quotation Terms"
                description="Company name, logo info, tax, GSTIN, validity, and discounts."
              />
              <SettingsLink
                href="/admin/payments?tab=rules"
                icon={Percent}
                title="Commission Rules & Payout Policy"
                description="Configure default rates (30%/15%/5%), renewals, and payout limits."
              />
              <SettingsLink
                href="/admin/automation"
                icon={Cpu}
                title="Automation & Job Worker"
                description="Reminder timings, daily/weekly summaries, and failed job retries."
              />
              <SettingsLink
                href="/admin/support"
                icon={LifeBuoy}
                title="Partner Support Inbox"
                description="Respond to partner inquiries and resolve tickets."
              />
              <SettingsLink
                href="/admin/announcements"
                icon={Megaphone}
                title="Announcements"
                description="Publish operational updates to partner dashboards."
              />
            </div>
          </PageSection>

          <PageSection title="Push & App Install">
            <div className="space-y-4">
              <PushNotificationCard />
              <InstallAppCard />
            </div>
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

          <PageSection title="Account">
            <Card className="p-4">
              <p className="text-secondary mb-4 text-sm">
                Sign out when you&apos;re finished using this device.
              </p>
              <SignOutButton />
            </Card>
          </PageSection>
        </div>
      </div>
    </div>
  );
}
