import Link from "next/link";
import { ArrowUpRight, MonitorPlay } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { AdminResourcesClient } from "@/features/resources/components/admin-resources-client";

export default async function AdminResourcesPage() {
  await requireUser("ADMIN");

  const [resources, trainingModules] = await Promise.all([
    db.salesResource.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      take: 200,
    }),
    db.trainingModule.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        _count: {
          select: {
            progress: { where: { status: "COMPLETED" } },
          },
        },
      },
      take: 100,
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resources & Training"
        description="Manage live ERP demos, sales brochures, calling scripts, templates, FAQs, and partner training modules."
      />

      <PageSection title="Live Demonstration Environment">
        <Link
          href="/admin/resources/demo"
          className="focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
        >
          <Card className="hover:border-primary/40 flex items-center gap-3 p-4 transition-colors">
            <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
              <MonitorPlay className="size-5" aria-hidden="true" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">Demo environments</span>
              <span className="text-secondary mt-1 block text-sm">
                Configure, verify, and publish approved live ERP demonstration
                links.
              </span>
            </span>
            <ArrowUpRight
              className="text-secondary size-4"
              aria-hidden="true"
            />
          </Card>
        </Link>
      </PageSection>

      <AdminResourcesClient
        resources={resources.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          resourceType: r.resourceType,
          category: r.category,
          storageKey: r.storageKey,
          fileName: r.originalFileName,
          externalUrl: r.externalUrl,
          content: r.content,
          isPublished: r.isPublished,
          sortOrder: r.sortOrder,
          createdAt: r.createdAt.toISOString(),
        }))}
        trainingModules={trainingModules.map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description,
          videoUrl: m.videoUrl,
          estimatedDuration: m.estimatedDuration,
          isRequired: m.isRequired,
          isPublished: m.isPublished,
          sortOrder: m.sortOrder,
          completedCount: m._count.progress,
        }))}
      />
    </div>
  );
}
