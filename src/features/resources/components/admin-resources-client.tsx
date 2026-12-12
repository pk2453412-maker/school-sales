"use client";

import { useActionState, useState } from "react";
import {
  BookOpen,
  Download,
  ExternalLink,
  FilePlus2,
  FolderPlus,
  Trash2,
} from "lucide-react";
import type { SalesResourceType } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createSalesResourceAction,
  createTrainingModuleAction,
  deleteResourceAction,
  initializeTrainingModulesAction,
  toggleResourcePublishAction,
  toggleTrainingPublishAction,
} from "@/features/resources/actions/resources";

type AdminResourceRow = {
  id: string;
  title: string;
  description: string | null;
  resourceType: SalesResourceType;
  category: string;
  storageKey: string | null;
  fileName: string | null;
  externalUrl: string | null;
  content: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
};

type AdminTrainingRow = {
  id: string;
  title: string;
  description: string;
  videoUrl: string | null;
  estimatedDuration: number | null;
  isRequired: boolean;
  isPublished: boolean;
  sortOrder: number;
  completedCount: number;
};

const RESOURCE_TYPES: { value: SalesResourceType; label: string }[] = [
  { value: "BROCHURE", label: "School Brochure (PDF/Image)" },
  { value: "PRESENTATION", label: "Product Presentation" },
  { value: "IMAGE", label: "Product Image" },
  { value: "CALLING_SCRIPT", label: "Calling Script" },
  { value: "WHATSAPP_TEMPLATE", label: "WhatsApp Message Template" },
  { value: "EMAIL_TEMPLATE", label: "Email Template" },
  { value: "OBJECTION_HANDLING", label: "Objection Handling" },
  { value: "QUOTATION_GUIDE", label: "Quotation Guide" },
  { value: "FEATURE_GUIDE", label: "Product Feature Guide" },
  { value: "FAQ", label: "Frequently Asked Question" },
  { value: "VIDEO_LINK", label: "Training Video Link" },
  { value: "EXTERNAL_LINK", label: "External Link" },
];

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

export function AdminResourcesClient({
  resources,
  trainingModules,
}: {
  resources: AdminResourceRow[];
  trainingModules: AdminTrainingRow[];
}) {
  const [resState, resAction, resPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => createSalesResourceAction(prev, fd), INITIAL_FEEDBACK);
  const [trainState, trainAction, trainPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => createTrainingModuleAction(prev, fd), INITIAL_FEEDBACK);
  const [initMessage, setInitMessage] = useState<string>("");

  async function handleInitTraining() {
    setInitMessage("");
    const res = await initializeTrainingModulesAction();
    setInitMessage(res.success ?? res.error ?? "");
  }

  return (
    <div className="space-y-8">
      {/* Add Resource */}
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <FolderPlus className="text-primary size-5" />
          <h2 className="text-lg font-semibold">
            Add Sales Resource or Template
          </h2>
        </div>
        <p className="text-secondary text-xs leading-relaxed">
          Upload brochures/presentations (stored privately outside webroot) or
          publish calling scripts, WhatsApp/email templates, and FAQs. Supports
          placeholders like {"{{school_name}}"}, {"{{contact_person}}"},{" "}
          {"{{partner_name}}"}, {"{{demo_url}}"}, and {"{{referral_url}}"}.
        </p>

        <form action={resAction} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="res-title">Title</Label>
              <Input
                id="res-title"
                name="title"
                required
                minLength={2}
                placeholder="e.g. ArclivoLabs School ERP Brochure"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-type">Resource Type</Label>
              <Select id="res-type" name="resourceType" defaultValue="BROCHURE">
                {RESOURCE_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-category">Category</Label>
              <Input
                id="res-category"
                name="category"
                defaultValue="Sales Materials"
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="res-url">External URL (Optional)</Label>
              <Input
                id="res-url"
                name="externalUrl"
                type="url"
                placeholder="https://..."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-sort">Sort Order</Label>
              <Input
                id="res-sort"
                name="sortOrder"
                type="number"
                defaultValue={10}
                min={0}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="res-desc">Short Description (Optional)</Label>
            <Input
              id="res-desc"
              name="description"
              maxLength={500}
              placeholder="Summary shown on partner resource card"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="res-file">Upload File (PDF, JPG, PNG, WEBP)</Label>
            <Input
              id="res-file"
              name="file"
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              className="w-full max-w-full min-w-0"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="res-content">
              Script / Message Template / FAQ Content (Optional)
            </Label>
            <Textarea
              id="res-content"
              name="content"
              rows={4}
              maxLength={15000}
              placeholder="Write calling script, message template, objection response, or FAQ answer..."
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isPublished"
              defaultChecked
              className="border-border size-4 rounded"
            />
            <span>Publish immediately to active Sales Partners</span>
          </label>

          {resState?.error && (
            <p className="text-danger text-sm">{resState.error}</p>
          )}
          {resState?.success && (
            <p className="text-success text-sm">{resState.success}</p>
          )}

          <Button type="submit" disabled={resPending} className="gap-1.5">
            <FilePlus2 className="size-4" />
            {resPending ? "Saving..." : "Save Sales Resource"}
          </Button>
        </form>
      </Card>

      {/* Resources Inventory */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Sales Resources &amp; Templates ({resources.length})
        </h2>
        {resources.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {resources.map((item) => (
              <Card
                key={item.id}
                className="flex flex-col justify-between gap-3 p-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{item.title}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge>{item.resourceType.replaceAll("_", " ")}</Badge>
                      <Badge
                        className={
                          item.isPublished
                            ? "bg-success/10 text-success"
                            : "bg-muted text-secondary"
                        }
                      >
                        {item.isPublished ? "Published" : "Draft"}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-secondary text-xs">
                    Category: {item.category} &middot; Order: {item.sortOrder}
                  </p>
                  {item.description && (
                    <p className="text-secondary text-xs">{item.description}</p>
                  )}
                  {item.content && (
                    <p className="border-border bg-muted/40 text-secondary line-clamp-3 rounded-lg border p-2.5 text-xs whitespace-pre-wrap">
                      {item.content}
                    </p>
                  )}
                </div>

                <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div className="flex flex-wrap gap-2 text-xs">
                    {item.storageKey && (
                      <a
                        href={`/api/resources/${item.id}/download`}
                        className="text-primary inline-flex items-center gap-1 underline"
                      >
                        <Download className="size-3.5" />
                        {item.fileName ?? "Download"}
                      </a>
                    )}
                    {item.externalUrl && (
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary inline-flex items-center gap-1 underline"
                      >
                        <ExternalLink className="size-3.5" />
                        Open URL
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <form action={toggleResourcePublishAction}>
                      <input type="hidden" name="resourceId" value={item.id} />
                      <input
                        type="hidden"
                        name="isPublished"
                        value={String(!item.isPublished)}
                      />
                      <Button type="submit" variant="outline" size="sm">
                        {item.isPublished ? "Unpublish" : "Publish"}
                      </Button>
                    </form>
                    <form action={deleteResourceAction}>
                      <input type="hidden" name="resourceId" value={item.id} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${item.title}`}
                        className="text-danger"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </form>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-5">
            <p className="text-secondary text-sm">
              No sales resources created yet. Add your first brochure, script,
              template, or FAQ above.
            </p>
          </Card>
        )}
      </section>

      {/* Training Center Administration */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="text-primary size-5" />
            <div>
              <h2 className="text-lg font-semibold">
                Partner Training Modules ({trainingModules.length})
              </h2>
              <p className="text-secondary text-xs">
                Publish onboarding lessons and track partner completion
                progress.
              </p>
            </div>
          </div>
          {trainingModules.length === 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={handleInitTraining}
            >
              Initialize 10 Suggested Modules
            </Button>
          )}
        </div>

        {initMessage && (
          <p className="text-primary text-sm" role="status">
            {initMessage}
          </p>
        )}

        <Card className="space-y-4 p-5">
          <h3 className="font-semibold">Add Training Module</h3>
          <form action={trainAction} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="train-title">Module Title</Label>
                <Input
                  id="train-title"
                  name="title"
                  required
                  minLength={3}
                  placeholder="e.g. Conducting a Live School ERP Demo"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="train-duration">Minutes</Label>
                  <Input
                    id="train-duration"
                    name="estimatedDuration"
                    type="number"
                    defaultValue={10}
                    min={1}
                    max={300}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="train-order">Order</Label>
                  <Input
                    id="train-order"
                    name="sortOrder"
                    type="number"
                    defaultValue={trainingModules.length + 1}
                    min={0}
                  />
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="train-desc">Summary</Label>
                <Input
                  id="train-desc"
                  name="description"
                  required
                  minLength={5}
                  placeholder="Brief lesson outcome"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="train-video">HTTPS Video URL (Optional)</Label>
                <Input
                  id="train-video"
                  name="videoUrl"
                  type="url"
                  placeholder="https://..."
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="train-content">Lesson Notes</Label>
              <Textarea
                id="train-content"
                name="content"
                rows={3}
                required
                minLength={10}
                placeholder="Structured talking points and practical steps..."
              />
            </div>
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="isPublished"
                  defaultChecked
                  className="border-border size-4 rounded"
                />
                <span>Publish module</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="isRequired"
                  className="border-border size-4 rounded"
                />
                <span>Mark recommended/required for onboarding</span>
              </label>
            </div>
            {trainState?.error && (
              <p className="text-danger text-sm">{trainState.error}</p>
            )}
            {trainState?.success && (
              <p className="text-success text-sm">{trainState.success}</p>
            )}
            <Button type="submit" disabled={trainPending}>
              {trainPending ? "Creating..." : "Create Training Module"}
            </Button>
          </form>
        </Card>

        {trainingModules.length > 0 && (
          <Card className="divide-border divide-y">
            {trainingModules.map((mod) => (
              <div
                key={mod.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {mod.sortOrder}. {mod.title}
                  </p>
                  <p className="text-secondary text-xs">
                    {mod.description} &middot; {mod.estimatedDuration ?? 10} min
                    &middot; {mod.completedCount} completions
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    className={
                      mod.isPublished
                        ? "bg-success/10 text-success"
                        : "bg-muted text-secondary"
                    }
                  >
                    {mod.isPublished ? "Published" : "Draft"}
                  </Badge>
                  <form action={toggleTrainingPublishAction}>
                    <input type="hidden" name="moduleId" value={mod.id} />
                    <input
                      type="hidden"
                      name="isPublished"
                      value={String(!mod.isPublished)}
                    />
                    <Button type="submit" variant="outline" size="sm">
                      {mod.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                  </form>
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
