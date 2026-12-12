import { Megaphone } from "lucide-react";
import { Card } from "@/components/ui/card";
import type {
  DashboardAnnouncement,
  DashboardModule,
} from "@/features/dashboard/dashboard.types";

export function Announcements({
  module,
}: {
  module: DashboardModule<DashboardAnnouncement[]>;
}) {
  if (module.status === "not_implemented" || module.status === "empty") {
    return null;
  }

  if (module.status === "temporary_failure") {
    return (
      <Card role="status" className="flex items-start gap-3 p-4">
        <Megaphone
          aria-hidden="true"
          className="text-secondary mt-0.5 size-5"
        />
        <p className="text-secondary text-sm">{module.message}</p>
      </Card>
    );
  }

  if (!module.data.length) return null;

  return (
    <section aria-labelledby="announcements-heading" className="space-y-3">
      <h2 id="announcements-heading" className="text-lg font-semibold">
        Important announcements
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {module.data.map((announcement) => (
          <Card key={announcement.id} className="p-4">
            <h3 className="font-medium">{announcement.title}</h3>
            <p className="text-secondary mt-1 text-sm leading-5">
              {announcement.message}
            </p>
            <time
              dateTime={announcement.publishedAt}
              className="text-secondary mt-3 block text-xs"
            >
              {new Intl.DateTimeFormat("en-IN", {
                dateStyle: "medium",
              }).format(new Date(announcement.publishedAt))}
            </time>
          </Card>
        ))}
      </div>
    </section>
  );
}
