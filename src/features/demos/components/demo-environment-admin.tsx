"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  acknowledgeDemoIsolationAction,
  createDemoEnvironmentAction,
  saveDemoDurationsAction,
  updateDemoEnvironmentStatusAction,
} from "@/features/demos/actions/demos";
import {
  DEMO_ENVIRONMENT_LABELS,
  type DEMO_ENVIRONMENT_LABELS as DemoEnvironmentLabels,
} from "@/features/demos/demo.types";

type Environment = {
  id: string;
  name: string;
  description: string;
  demoUrl: string;
  demoType: keyof typeof DemoEnvironmentLabels;
  instructions: string | null;
  isActive: boolean;
  sortOrder: number;
  updatedAt: Date;
  createdBy: { fullName: string };
};

export function DemoEnvironmentAdmin({
  environments,
  durations,
  isolationAcknowledged,
}: {
  environments: Environment[];
  durations: number[];
  isolationAcknowledged: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [durationText, setDurationText] = useState(durations.join(", "));
  const [error, setError] = useState("");

  async function acknowledge() {
    if (pending) return;
    setPending(true);
    const result = await acknowledgeDemoIsolationAction();
    if (result.kind === "success") {
      toast.success("Demo safety acknowledgement recorded.");
      router.refresh();
    } else {
      toast.error("Unable to record the acknowledgement.");
    }
    setPending(false);
  }

  async function saveDurations(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const values = durationText
      .split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value));
    setPending(true);
    const result = await saveDemoDurationsAction({ durations: values });
    if (result.kind === "success") {
      toast.success("Duration options saved.");
      router.refresh();
    } else {
      setError(
        "message" in result
          ? (result.message ?? "Choose valid durations.")
          : "Use unique 15-minute increments from 15 to 120.",
      );
    }
    setPending(false);
  }

  async function setActive(environment: Environment, isActive: boolean) {
    if (pending) return;
    setPending(true);
    const result = await updateDemoEnvironmentStatusAction({
      id: environment.id,
      isActive,
      confirmedIsolation: true,
    });
    if (result.kind === "success") {
      toast.success(
        isActive ? "Environment published." : "Environment hidden.",
      );
      router.refresh();
    } else {
      toast.error(
        result.kind === "missing_isolation_acknowledgement"
          ? "Confirm the demo safety requirements first."
          : "Unable to update the environment.",
      );
    }
    setPending(false);
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Demo safety gate</h2>
          <p className="text-secondary mt-1 text-sm leading-6">
            Only publish environments you have verified use synthetic data, are
            isolated from school production systems, and block sensitive actions
            such as real messaging and payments. This portal cannot verify a
            separate ERP environment or its data isolation for you.
          </p>
        </div>
        {isolationAcknowledged ? (
          <p className="text-success text-sm font-medium">
            Safety acknowledgement recorded by an administrator.
          </p>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={acknowledge}
            disabled={pending}
          >
            I verified the demo safety requirements
          </Button>
        )}
      </Card>

      <CreateEnvironmentForm disabled={!isolationAcknowledged || pending} />

      <Card className="p-4 sm:p-5">
        <h2 className="font-semibold">Demo duration options</h2>
        <p className="text-secondary mt-1 text-sm">
          Enter unique 15-minute increments, separated by commas (15–120).
        </p>
        <form
          onSubmit={saveDurations}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="demo-durations">Minutes</Label>
            <Input
              id="demo-durations"
              value={durationText}
              onChange={(event) => setDurationText(event.target.value)}
              placeholder="15, 30, 45, 60"
              disabled={pending}
            />
          </div>
          <Button type="submit" variant="outline" disabled={pending}>
            Save durations
          </Button>
        </form>
        {error && (
          <p className="text-danger mt-2 text-sm" role="alert">
            {error}
          </p>
        )}
      </Card>

      <section className="space-y-3" aria-labelledby="environments-heading">
        <div>
          <h2 id="environments-heading" className="font-semibold">
            Configured environments
          </h2>
          <p className="text-secondary mt-1 text-sm">
            Environments are unpublished until explicitly activated.
          </p>
        </div>
        {environments.length === 0 ? (
          <Card className="border-dashed p-5">
            <p className="font-medium">No demo environments configured</p>
            <p className="text-secondary mt-1 text-sm">
              Add only real, approved demonstration environments. No links are
              generated automatically.
            </p>
          </Card>
        ) : (
          environments.map((environment) => (
            <Card
              key={environment.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5"
            >
              <div className="min-w-0">
                <p className="font-semibold">{environment.name}</p>
                <p className="text-secondary mt-1 text-sm">
                  {DEMO_ENVIRONMENT_LABELS[environment.demoType]} ·{" "}
                  {environment.isActive ? "Published" : "Unpublished"}
                </p>
                <p className="mt-2 text-sm break-all">{environment.demoUrl}</p>
                <p className="text-secondary mt-2 text-sm">
                  Added by {environment.createdBy.fullName}
                </p>
              </div>
              <Button
                type="button"
                variant={environment.isActive ? "outline" : "primary"}
                onClick={() => setActive(environment, !environment.isActive)}
                disabled={pending || !isolationAcknowledged}
              >
                {environment.isActive ? "Unpublish" : "Publish"}
              </Button>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}

function CreateEnvironmentForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const result = await createDemoEnvironmentAction({
      name: formData.get("name"),
      description: formData.get("description"),
      demoUrl: formData.get("demoUrl"),
      demoType: formData.get("demoType"),
      instructions: formData.get("instructions"),
      sortOrder: formData.get("sortOrder"),
      confirmedIsolation: formData.get("confirmedIsolation") === "on",
    });
    if (result.kind === "success") {
      toast.success("Demo environment added. It remains unpublished.");
      event.currentTarget.reset();
      router.refresh();
    } else {
      setError(
        "message" in result
          ? (result.message ??
              "Check the environment URL and required details.")
          : result.kind === "missing_isolation_acknowledgement"
            ? "Record the demo safety acknowledgement first."
            : "Check the environment URL and required details.",
      );
    }
    setPending(false);
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="font-semibold">Add a demo environment</h2>
      <p className="text-secondary mt-1 text-sm">
        Use a public HTTPS address. The URL is not fetched or probed by this
        application.
      </p>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="demo-name">Environment name</Label>
          <Input
            id="demo-name"
            name="name"
            minLength={2}
            maxLength={100}
            required
            disabled={disabled || pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="demo-type">Portal</Label>
          <select
            id="demo-type"
            name="demoType"
            required
            disabled={disabled || pending}
            className="border-border bg-card text-foreground focus-visible:ring-primary h-11 w-full rounded-lg border px-3 focus-visible:ring-2 focus-visible:outline-none"
          >
            {Object.entries(DEMO_ENVIRONMENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="demo-url">Live demo URL</Label>
          <Input
            id="demo-url"
            name="demoUrl"
            type="url"
            placeholder="https://demo.example.com"
            required
            disabled={disabled || pending}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="demo-description">Description</Label>
          <Textarea
            id="demo-description"
            name="description"
            minLength={2}
            maxLength={1000}
            rows={3}
            required
            disabled={disabled || pending}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="demo-instructions">Instructions (optional)</Label>
          <Textarea
            id="demo-instructions"
            name="instructions"
            maxLength={1000}
            rows={2}
            disabled={disabled || pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="demo-sort-order">Display order</Label>
          <Input
            id="demo-sort-order"
            name="sortOrder"
            type="number"
            min={0}
            max={10000}
            defaultValue={0}
            required
            disabled={disabled || pending}
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="confirmedIsolation"
            required
            disabled={disabled || pending}
            className="accent-primary size-4"
          />
          I confirm this environment contains approved synthetic data and is
          isolated from production.
        </label>
        {error && (
          <p className="text-danger text-sm sm:col-span-2" role="alert">
            {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={disabled || pending}>
            Add unpublished environment
          </Button>
        </div>
      </form>
    </Card>
  );
}
