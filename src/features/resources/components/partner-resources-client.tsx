"use client";

import { useState, useTransition } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  MessageSquareText,
  PlayCircle,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updateTrainingProgressAction } from "@/features/resources/actions/resources";

type ResourceRow = {
  id: string;
  title: string;
  description: string | null;
  resourceType: string;
  category: string;
  storageKey: string | null;
  originalFileName: string | null;
  externalUrl: string | null;
  content: string | null;
};

type TrainingRow = {
  id: string;
  title: string;
  description: string;
  videoUrl: string | null;
  content: string;
  estimatedDuration: number;
  isRequired: boolean;
  progressStatus: string;
};

export function PartnerResourcesWorkspace({
  resources,
  trainingModules,
  partnerName,
  referralUrl,
  demoUrl,
}: {
  resources: ResourceRow[];
  trainingModules: TrainingRow[];
  partnerName: string;
  referralUrl: string;
  demoUrl: string;
}) {
  const [schoolName, setSchoolName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [quotationUrl, setQuotationUrl] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTrainingId, setActiveTrainingId] = useState<string | null>(
    trainingModules[0]?.id ?? null,
  );
  const [isPending, startTransition] = useTransition();

  function applyPlaceholders(text: string): string {
    return text
      .replaceAll("{{schoolName}}", schoolName.trim() || "[School Name]")
      .replaceAll(
        "{{contactPerson}}",
        contactPerson.trim() || "Principal / Director",
      )
      .replaceAll("{{partnerName}}", partnerName)
      .replaceAll("{{productName}}", "ArclivoLabs School ERP")
      .replaceAll("{{demoUrl}}", demoUrl || "[Live Demo URL]")
      .replaceAll("{{referralUrl}}", referralUrl || "[Referral URL]")
      .replaceAll("{{quotationUrl}}", quotationUrl.trim() || "[Quotation URL]");
  }

  async function handleCopy(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(
        () => setCopiedId((prev) => (prev === id ? null : prev)),
        2000,
      );
    } catch {
      // Clipboard blocked
    }
  }

  const documents = resources.filter((r) =>
    [
      "BROCHURE",
      "PRESENTATION",
      "IMAGE",
      "EXTERNAL_LINK",
      "VIDEO_LINK",
    ].includes(r.resourceType),
  );
  const templates = resources.filter((r) =>
    [
      "CALLING_SCRIPT",
      "WHATSAPP_TEMPLATE",
      "EMAIL_TEMPLATE",
      "OBJECTION_HANDLING",
      "QUOTATION_GUIDE",
      "FEATURE_GUIDE",
    ].includes(r.resourceType),
  );
  const faqs = resources.filter((r) => r.resourceType === "FAQ");

  const completedTraining = trainingModules.filter(
    (m) => m.progressStatus === "COMPLETED",
  ).length;
  const activeTraining =
    trainingModules.find((m) => m.id === activeTrainingId) ??
    trainingModules[0];

  return (
    <div className="space-y-8">
      {/* Published Documents & Media */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Brochures, presentations &amp; product materials
        </h2>
        {documents.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {documents.map((doc) => (
              <Card
                key={doc.id}
                className="flex flex-col justify-between gap-3 p-4"
              >
                <div>
                  <p className="text-secondary text-xs font-medium">
                    {doc.category} · {doc.resourceType.replaceAll("_", " ")}
                  </p>
                  <h3 className="mt-1 font-semibold">{doc.title}</h3>
                  {doc.description && (
                    <p className="text-secondary mt-1 text-sm leading-5">
                      {doc.description}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {doc.storageKey && (
                    <a
                      href={`/api/resources/${doc.id}/download`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      Download
                    </a>
                  )}
                  {doc.externalUrl && (
                    <a
                      href={doc.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                      Open
                    </a>
                  )}
                  {(doc.externalUrl || doc.storageKey) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleCopy(
                          doc.id,
                          doc.externalUrl ||
                            `${window.location.origin}/api/resources/${doc.id}/download`,
                        )
                      }
                    >
                      {copiedId === doc.id ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                      {copiedId === doc.id ? "Copied" : "Copy link"}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="border-dashed p-5 text-sm">
            <p className="font-medium">
              No brochures or presentations published yet
            </p>
            <p className="text-secondary mt-1">
              Administrator-uploaded brochures, presentations, and product media
              will appear here as soon as they are published.
            </p>
          </Card>
        )}
      </section>

      {/* Calling Scripts & Message Templates */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">
              Calling scripts &amp; message templates
            </h2>
            <p className="text-secondary mt-1 text-sm">
              Fill in school details below to personalize placeholders before
              copying. Always respect school opt-out preferences.
            </p>
          </div>
        </div>

        <Card className="grid gap-3 p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="text-secondary block">
              School name placeholder
            </span>
            <Input
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g. St. Xavier High School"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-secondary block">
              Contact person placeholder
            </span>
            <Input
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="e.g. Mr. Sharma"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-secondary block">
              Quotation URL placeholder
            </span>
            <Input
              value={quotationUrl}
              onChange={(e) => setQuotationUrl(e.target.value)}
              placeholder="Optional quote share link"
            />
          </label>
        </Card>

        {templates.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {templates.map((tpl) => {
              const preview = applyPlaceholders(
                tpl.content || tpl.description || "",
              );
              return (
                <Card key={tpl.id} className="space-y-3 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-secondary text-xs font-medium">
                        {tpl.category} · {tpl.resourceType.replaceAll("_", " ")}
                      </p>
                      <h3 className="mt-1 flex items-center gap-2 font-semibold">
                        <MessageSquareText
                          className="text-primary size-4 shrink-0"
                          aria-hidden="true"
                        />
                        {tpl.title}
                      </h3>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopy(tpl.id, preview)}
                    >
                      {copiedId === tpl.id ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                      {copiedId === tpl.id ? "Copied" : "Copy message"}
                    </Button>
                  </div>
                  <pre className="bg-muted/60 border-border max-h-56 overflow-y-auto rounded-lg border p-3 font-sans text-sm leading-6 whitespace-pre-wrap">
                    {preview}
                  </pre>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed p-5 text-sm">
            <p className="font-medium">No scripts or templates published yet</p>
            <p className="text-secondary mt-1">
              Administrator-published calling scripts, WhatsApp templates, email
              templates, and objection guides will appear here.
            </p>
          </Card>
        )}
      </section>

      {/* Sales Training Center */}
      <section id="training" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <GraduationCap
                className="text-primary size-5"
                aria-hidden="true"
              />
              Sales training center
            </h2>
            <p className="text-secondary mt-1 text-sm">
              Optional self-paced modules to help you conduct demos, generate
              quotations, and understand commissions.
            </p>
          </div>
          {trainingModules.length > 0 && (
            <span className="bg-muted rounded-full px-3 py-1 text-xs font-medium">
              {completedTraining} / {trainingModules.length} completed
            </span>
          )}
        </div>

        {trainingModules.length ? (
          <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-2">
              {trainingModules.map((mod) => {
                const isActive = activeTraining?.id === mod.id;
                const isDone = mod.progressStatus === "COMPLETED";
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveTrainingId(mod.id)}
                    className={`border-border bg-card flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                      isActive
                        ? "border-primary ring-primary/30 ring-1"
                        : "hover:bg-muted/50"
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2
                        className="text-success mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <PlayCircle
                        className="text-secondary mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{mod.title}</p>
                      <p className="text-secondary mt-0.5 text-xs">
                        {mod.estimatedDuration} min
                        {mod.isRequired ? " · Recommended" : ""}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeTraining && (
              <Card className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-secondary text-xs">
                      {activeTraining.estimatedDuration} minutes ·{" "}
                      {activeTraining.progressStatus.replaceAll("_", " ")}
                    </p>
                    <h3 className="mt-1 text-lg font-semibold">
                      {activeTraining.title}
                    </h3>
                  </div>
                  <form
                    action={(fd) => {
                      startTransition(async () => {
                        await updateTrainingProgressAction(fd);
                      });
                    }}
                  >
                    <input
                      type="hidden"
                      name="moduleId"
                      value={activeTraining.id}
                    />
                    <input
                      type="hidden"
                      name="status"
                      value={
                        activeTraining.progressStatus === "COMPLETED"
                          ? "IN_PROGRESS"
                          : "COMPLETED"
                      }
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isPending}
                      variant={
                        activeTraining.progressStatus === "COMPLETED"
                          ? "outline"
                          : "primary"
                      }
                    >
                      {activeTraining.progressStatus === "COMPLETED"
                        ? "Completed (mark incomplete)"
                        : "Mark as completed"}
                    </Button>
                  </form>
                </div>
                <p className="text-secondary text-sm leading-6">
                  {activeTraining.description}
                </p>
                {activeTraining.videoUrl && (
                  <div className="bg-muted rounded-lg p-3 text-sm">
                    <a
                      href={activeTraining.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1.5 font-medium hover:underline"
                    >
                      <PlayCircle className="size-4" aria-hidden="true" />
                      Open training video
                    </a>
                  </div>
                )}
                <div className="border-t pt-4 text-sm leading-6 whitespace-pre-line">
                  {activeTraining.content}
                </div>
              </Card>
            )}
          </div>
        ) : (
          <Card className="border-dashed p-5 text-sm">
            <p className="font-medium">No training modules published yet</p>
            <p className="text-secondary mt-1">
              Administrator-published training modules will appear here.
            </p>
          </Card>
        )}
      </section>

      {/* FAQs */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <HelpCircle className="text-primary size-5" aria-hidden="true" />
          Frequently asked questions
        </h2>
        {faqs.length ? (
          <div className="space-y-2">
            {faqs.map((faq) => (
              <details
                key={faq.id}
                className="border-border bg-card rounded-xl border p-4"
              >
                <summary className="cursor-pointer font-medium">
                  {faq.title}
                </summary>
                <p className="text-secondary mt-2 text-sm leading-6 whitespace-pre-line">
                  {faq.content || faq.description}
                </p>
              </details>
            ))}
          </div>
        ) : (
          <Card className="border-dashed p-4 text-sm">
            <p className="text-secondary">
              Frequently asked questions will appear here once published by an
              administrator.
            </p>
          </Card>
        )}
      </section>
    </div>
  );
}
