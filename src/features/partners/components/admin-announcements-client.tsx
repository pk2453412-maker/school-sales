"use client";

import { useActionState, useState } from "react";
import { Megaphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createAnnouncementAction,
  toggleAnnouncementPublishAction,
} from "@/features/partners/actions/partners";

type AnnouncementRow = {
  id: string;
  title: string;
  content: string;
  audience: string;
  priority: string;
  isPublished: boolean;
  publishedAt: string;
  expiresAt: string | null;
  recipientCount: number;
};

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

export function AdminAnnouncementsClient({
  announcements,
  partners,
}: {
  announcements: AnnouncementRow[];
  partners: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState<ActionFeedback, FormData>(
    (prev, fd) => createAnnouncementAction(prev, fd),
    INITIAL_FEEDBACK,
  );
  const [audience, setAudience] = useState("ALL_PARTNERS");

  return (
    <div className="space-y-8">
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Megaphone className="text-primary size-5" />
          <h2 className="text-lg font-semibold">Create Announcement</h2>
        </div>
        <p className="text-secondary text-xs">
          Published announcements appear on partner/admin dashboards and trigger
          in-app notifications (plus Web Push where subscribed and permitted).
        </p>

        <form action={action} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="ann-title">Title</Label>
              <Input
                id="ann-title"
                name="title"
                required
                minLength={3}
                placeholder="e.g. Updated School ERP Product Brochure Available"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ann-priority">Priority</Label>
              <Select id="ann-priority" name="priority" defaultValue="NORMAL">
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ann-audience">Audience</Label>
              <Select
                id="ann-audience"
                name="audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
              >
                <option value="ALL_PARTNERS">All Active Sales Partners</option>
                <option value="SELECTED_PARTNERS">Selected Partners</option>
                <option value="ADMINS">Administrators Only</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ann-expires">Expiration Date (Optional)</Label>
              <Input id="ann-expires" name="expiresAt" type="date" />
            </div>
          </div>

          {audience === "SELECTED_PARTNERS" && (
            <div className="border-border space-y-2 rounded-lg border p-3">
              <Label className="text-xs">Select Recipients</Label>
              <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2">
                {partners.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      name="recipientPartnerIds"
                      value={p.id}
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <Label htmlFor="ann-content">Message</Label>
            <Textarea
              id="ann-content"
              name="content"
              rows={4}
              required
              minLength={5}
              placeholder="Write clear, actionable details..."
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isPublished"
              defaultChecked
              className="size-4"
            />
            <span>Publish immediately and send portal notifications</span>
          </label>

          {state?.error && <p className="text-danger text-sm">{state.error}</p>}
          {state?.success && (
            <p className="text-success text-sm">{state.success}</p>
          )}

          <Button type="submit" disabled={pending}>
            {pending ? "Publishing..." : "Save Announcement"}
          </Button>
        </form>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Announcement History ({announcements.length})
        </h2>
        {announcements.length > 0 ? (
          <div className="space-y-3">
            {announcements.map((item) => (
              <Card key={item.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{item.title}</span>
                      <Badge>{item.priority}</Badge>
                      <Badge>{item.audience.replaceAll("_", " ")}</Badge>
                      <Badge
                        className={
                          item.isPublished
                            ? "bg-success/10 text-success"
                            : "bg-muted text-secondary"
                        }
                      >
                        {item.isPublished ? "Published" : "Unpublished"}
                      </Badge>
                    </div>
                    <p className="text-secondary mt-1 text-xs">
                      Published{" "}
                      {new Date(item.publishedAt).toLocaleDateString("en-IN")}
                      {item.expiresAt
                        ? ` · Expires ${new Date(item.expiresAt).toLocaleDateString("en-IN")}`
                        : ""}
                      {item.audience === "SELECTED_PARTNERS"
                        ? ` · ${item.recipientCount} selected partners`
                        : ""}
                    </p>
                  </div>

                  <form action={toggleAnnouncementPublishAction}>
                    <input
                      type="hidden"
                      name="announcementId"
                      value={item.id}
                    />
                    <input
                      type="hidden"
                      name="isPublished"
                      value={String(!item.isPublished)}
                    />
                    <Button type="submit" size="sm" variant="outline">
                      {item.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                  </form>
                </div>
                <p className="text-secondary text-sm whitespace-pre-wrap">
                  {item.content}
                </p>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-5">
            <p className="text-secondary text-sm">
              No announcements created yet.
            </p>
          </Card>
        )}
      </section>
    </div>
  );
}
