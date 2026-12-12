import { PageHeader } from "@/components/shared/page-header";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { AdminAnnouncementsClient } from "@/features/partners/components/admin-announcements-client";

export default async function AdminAnnouncementsPage() {
  await requireUser("ADMIN");

  const [announcements, partners] = await Promise.all([
    db.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        _count: { select: { recipients: true } },
      },
    }),
    db.salesPartner.findMany({
      where: { user: { status: "ACTIVE" } },
      orderBy: { user: { fullName: "asc" } },
      take: 300,
      select: {
        id: true,
        partnerCode: true,
        user: { select: { fullName: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        description="Publish important operational notices to all active sales partners, selected partners, or administrators."
      />
      <AdminAnnouncementsClient
        announcements={announcements.map((a) => ({
          id: a.id,
          title: a.title,
          content: a.content,
          audience: a.audience,
          priority: a.priority,
          isPublished: a.isPublished,
          publishedAt: a.publishedAt.toISOString(),
          expiresAt: a.expiresAt?.toISOString() ?? null,
          recipientCount: a._count.recipients,
        }))}
        partners={partners.map((p) => ({
          id: p.id,
          label: `${p.user.fullName} (${p.partnerCode})`,
        }))}
      />
    </div>
  );
}
