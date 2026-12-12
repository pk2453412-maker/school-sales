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
  createPricingPlanAction,
  createPricingVersionAction,
  savePricingAddonAction,
  setPricingPlanActiveAction,
} from "@/features/pricing/actions/pricing";
import {
  formatIndianCurrency,
  getPricingTypeLabel,
} from "@/features/pricing/pricing.utils";

type VersionView = {
  id: string;
  version: number;
  pricePerStudent: string | null;
  flatSubscriptionPrice: string | null;
  minimumSubscriptionAmount: string | null;
  setupFee: string;
  monthlyDiscount: string;
  annualDiscount: string;
  effectiveFrom: Date;
  effectiveUntil: Date | null;
  features: {
    featureName: string;
    description: string | null;
    isIncluded: boolean;
    sortOrder: number;
  }[];
};

type PlanView = {
  id: string;
  planCode: string;
  name: string;
  description: string;
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
  currency: string;
  billingCycleOptions: ("MONTHLY" | "ANNUAL")[];
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  versions: VersionView[];
};

type AddonView = {
  id: string;
  planId: string | null;
  name: string;
  description: string | null;
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
  price: string;
  billingCycle: "MONTHLY" | "ANNUAL" | "ONE_TIME";
  isActive: boolean;
};

export function AdminPricingSettings({
  plans,
  addons,
}: {
  plans: PlanView[];
  addons: AddonView[];
}) {
  return (
    <div className="space-y-6">
      <CreatePlanForm />
      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">Configured packages</h2>
          <p className="text-secondary mt-1 text-sm">
            Package prices are effective-dated versions. Issued quotations keep
            their saved line items and amounts.
          </p>
        </div>
        {plans.length ? (
          plans.map((plan) => (
            <PricingPlanAdminCard key={plan.id} plan={plan} />
          ))
        ) : (
          <Card className="border-dashed p-5">
            <p className="font-medium">No pricing packages configured</p>
            <p className="text-secondary mt-1 text-sm">
              No sample prices are published. Create a package with approved
              commercial terms.
            </p>
          </Card>
        )}
      </section>
      <AddonsAdmin addons={addons} plans={plans} />
    </div>
  );
}

function CreatePlanForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const cycles = formData.getAll("billingCycleOptions").map(String);
    const features = String(formData.get("features") ?? "")
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    const result = await createPricingPlanAction({
      planCode: formData.get("planCode"),
      name: formData.get("name"),
      description: formData.get("description"),
      pricingType: formData.get("pricingType"),
      billingCycleOptions: cycles,
      pricePerStudent: formData.get("pricePerStudent") || undefined,
      flatSubscriptionPrice: formData.get("flatSubscriptionPrice") || undefined,
      minimumSubscriptionAmount:
        formData.get("minimumSubscriptionAmount") || undefined,
      setupFee: formData.get("setupFee"),
      monthlyDiscount: formData.get("monthlyDiscount"),
      annualDiscount: formData.get("annualDiscount"),
      effectiveFrom: formData.get("effectiveFrom"),
      features,
      sortOrder: formData.get("sortOrder"),
    });
    if (result.kind === "success") {
      toast.success("Package created as unpublished.");
      form.reset();
      router.refresh();
    } else {
      setError(
        "message" in result
          ? (result.message ?? "Check the package details.")
          : result.kind === "duplicate"
            ? "That package code is already in use."
            : "Unable to create the package.",
      );
    }
    setPending(false);
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="font-semibold">Create a pricing package</h2>
      <p className="text-secondary mt-1 text-sm">
        The package starts unpublished. Hybrid pricing is a fixed subscription
        amount plus the per-student amount.
      </p>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="plan-code">Package code</Label>
          <Input
            id="plan-code"
            name="planCode"
            required
            maxLength={40}
            pattern="[A-Za-z][A-Za-z0-9_-]{1,39}"
            placeholder="SCHOOL_STANDARD"
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-name">Package name</Label>
          <Input
            id="plan-name"
            name="name"
            required
            maxLength={100}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="plan-description">Description</Label>
          <Textarea
            id="plan-description"
            name="description"
            required
            minLength={2}
            maxLength={1000}
            rows={2}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pricing-model">Pricing model</Label>
          <select
            id="pricing-model"
            name="pricingType"
            className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
          >
            <option value="PER_STUDENT">Per student</option>
            <option value="FLAT_RATE">Flat rate</option>
            <option value="HYBRID">Hybrid (fixed + per student)</option>
          </select>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Billing cycles</legend>
          <div className="flex min-h-11 items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="billingCycleOptions"
                value="MONTHLY"
                defaultChecked
                className="accent-primary size-4"
              />
              Monthly
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="billingCycleOptions"
                value="ANNUAL"
                className="accent-primary size-4"
              />
              Annual
            </label>
          </div>
        </fieldset>
        <MoneyInput
          id="new-price-per-student"
          name="pricePerStudent"
          label="Monthly price per student (INR)"
          optional
          disabled={pending}
        />
        <MoneyInput
          id="new-flat-price"
          name="flatSubscriptionPrice"
          label="Monthly fixed subscription (INR)"
          optional
          disabled={pending}
        />
        <MoneyInput
          id="new-minimum"
          name="minimumSubscriptionAmount"
          label="Minimum subscription (INR)"
          optional
          disabled={pending}
        />
        <MoneyInput
          id="new-setup"
          name="setupFee"
          label="One-time setup fee (INR)"
          defaultValue="0"
          disabled={pending}
        />
        <PercentInput
          id="new-monthly-discount"
          name="monthlyDiscount"
          label="Package monthly discount (%)"
          disabled={pending}
        />
        <PercentInput
          id="new-annual-discount"
          name="annualDiscount"
          label="Package annual discount (%)"
          disabled={pending}
        />
        <div className="space-y-1.5">
          <Label htmlFor="new-effective-from">Effective from</Label>
          <Input
            id="new-effective-from"
            name="effectiveFrom"
            type="date"
            defaultValue={new Date().toISOString().slice(0, 10)}
            required
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-sort-order">Display order</Label>
          <Input
            id="new-sort-order"
            name="sortOrder"
            type="number"
            min={0}
            max={10000}
            defaultValue={0}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="new-features">Included features (one per line)</Label>
          <Textarea
            id="new-features"
            name="features"
            rows={4}
            maxLength={6000}
            disabled={pending}
          />
        </div>
        {error && (
          <p className="text-danger text-sm sm:col-span-2" role="alert">
            {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending}>
            Create unpublished package
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PricingPlanAdminCard({ plan }: { plan: PlanView }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const activeVersion = plan.versions[0];

  async function toggleActive() {
    if (pending) return;
    setPending(true);
    const result = await setPricingPlanActiveAction({
      planId: plan.id,
      isActive: !plan.isActive,
    });
    if (result.kind === "success") {
      toast.success(
        plan.isActive ? "Package unpublished." : "Package published.",
      );
      router.refresh();
    } else {
      setError(
        result.kind === "no_current_version"
          ? "Add an effective pricing version before publishing."
          : "Unable to update the package.",
      );
    }
    setPending(false);
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-secondary text-xs font-medium">{plan.planCode}</p>
          <h3 className="mt-1 font-semibold">{plan.name}</h3>
          <p className="text-secondary mt-1 max-w-2xl text-sm leading-6">
            {plan.description}
          </p>
          <p className="text-secondary mt-2 text-xs">
            {getPricingTypeLabel(plan.pricingType)} ·{" "}
            {plan.billingCycleOptions
              .map((cycle) => cycle.toLowerCase())
              .join(" and ")}{" "}
            billing · {plan.isActive ? "Published" : "Unpublished"}
          </p>
        </div>
        <Button
          type="button"
          variant={plan.isActive ? "outline" : "primary"}
          onClick={toggleActive}
          disabled={pending}
        >
          {plan.isActive ? "Unpublish" : "Publish"}
        </Button>
      </div>
      {activeVersion ? (
        <div className="bg-muted grid gap-3 rounded-xl p-3 text-sm sm:grid-cols-3">
          <p>Version {activeVersion.version}</p>
          <p>
            Per student:{" "}
            {activeVersion.pricePerStudent
              ? formatIndianCurrency(activeVersion.pricePerStudent)
              : "—"}
          </p>
          <p>
            Fixed base:{" "}
            {activeVersion.flatSubscriptionPrice
              ? formatIndianCurrency(activeVersion.flatSubscriptionPrice)
              : "—"}
          </p>
          <p>
            Minimum:{" "}
            {activeVersion.minimumSubscriptionAmount
              ? formatIndianCurrency(activeVersion.minimumSubscriptionAmount)
              : "—"}
          </p>
          <p>Setup fee: {formatIndianCurrency(activeVersion.setupFee)}</p>
          <p>
            Effective from:{" "}
            {new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              timeZone: "UTC",
            }).format(activeVersion.effectiveFrom)}
          </p>
          <p>Annual discount: {activeVersion.annualDiscount}%</p>
          {activeVersion.features.length > 0 && (
            <ul className="space-y-1 sm:col-span-3">
              {activeVersion.features.map((feature) => (
                <li key={`${feature.sortOrder}-${feature.featureName}`}>
                  {feature.isIncluded ? "Included" : "Optional"}:{" "}
                  {feature.featureName}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-secondary text-sm">
          No pricing versions configured.
        </p>
      )}
      {plan.versions.length > 1 && (
        <details className="border-border border-t pt-3">
          <summary className="min-h-8 cursor-pointer text-sm font-medium">
            Version history ({plan.versions.length})
          </summary>
          <ul className="mt-2 space-y-2 text-sm">
            {plan.versions.slice(1).map((version) => (
              <li key={version.id} className="text-secondary">
                Version {version.version} · from{" "}
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeZone: "UTC",
                }).format(version.effectiveFrom)}
                {version.effectiveUntil
                  ? ` to ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(version.effectiveUntil)}`
                  : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="border-border border-t pt-3">
        <summary className="min-h-8 cursor-pointer text-sm font-medium">
          Create a new effective pricing version
        </summary>
        <PricingVersionForm plan={plan} version={activeVersion} />
      </details>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
    </Card>
  );
}

function PricingVersionForm({
  plan,
  version,
}: {
  plan: PlanView;
  version?: VersionView;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = await createPricingVersionAction({
      planId: plan.id,
      pricingType: plan.pricingType,
      billingCycleOptions: data.getAll("billingCycleOptions").map(String),
      pricePerStudent: data.get("pricePerStudent") || undefined,
      flatSubscriptionPrice: data.get("flatSubscriptionPrice") || undefined,
      minimumSubscriptionAmount:
        data.get("minimumSubscriptionAmount") || undefined,
      setupFee: data.get("setupFee"),
      monthlyDiscount: data.get("monthlyDiscount"),
      annualDiscount: data.get("annualDiscount"),
      effectiveFrom: data.get("effectiveFrom"),
      features: String(data.get("features") ?? "")
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean),
    });
    if (result.kind === "success") {
      toast.success(`Pricing version ${result.version} created.`);
      router.refresh();
    } else {
      setError(
        "message" in result
          ? (result.message ?? "Check the version details.")
          : result.kind === "overlap"
            ? "Choose an effective date after all existing versions."
            : result.kind === "effective_date_in_past"
              ? "The effective date must be today or later."
              : "Unable to create this version.",
      );
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
      <fieldset className="space-y-2 sm:col-span-2">
        <legend className="text-sm font-medium">Billing cycles</legend>
        <div className="flex min-h-10 items-center gap-4">
          {(["MONTHLY", "ANNUAL"] as const).map((cycle) => (
            <label key={cycle} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="billingCycleOptions"
                value={cycle}
                defaultChecked={plan.billingCycleOptions.includes(cycle)}
                className="accent-primary size-4"
              />
              {cycle === "MONTHLY" ? "Monthly" : "Annual"}
            </label>
          ))}
        </div>
      </fieldset>
      <MoneyInput
        id={`version-student-${plan.id}`}
        name="pricePerStudent"
        label="Monthly price per student (INR)"
        optional
        defaultValue={version?.pricePerStudent ?? ""}
        disabled={pending}
      />
      <MoneyInput
        id={`version-flat-${plan.id}`}
        name="flatSubscriptionPrice"
        label="Monthly fixed subscription (INR)"
        optional
        defaultValue={version?.flatSubscriptionPrice ?? ""}
        disabled={pending}
      />
      <MoneyInput
        id={`version-minimum-${plan.id}`}
        name="minimumSubscriptionAmount"
        label="Minimum subscription (INR)"
        optional
        defaultValue={version?.minimumSubscriptionAmount ?? ""}
        disabled={pending}
      />
      <MoneyInput
        id={`version-setup-${plan.id}`}
        name="setupFee"
        label="One-time setup fee (INR)"
        defaultValue={version?.setupFee ?? "0"}
        disabled={pending}
      />
      <PercentInput
        id={`version-monthly-discount-${plan.id}`}
        name="monthlyDiscount"
        label="Package monthly discount (%)"
        defaultValue={version?.monthlyDiscount ?? "0"}
        disabled={pending}
      />
      <PercentInput
        id={`version-annual-discount-${plan.id}`}
        name="annualDiscount"
        label="Package annual discount (%)"
        defaultValue={version?.annualDiscount ?? "0"}
        disabled={pending}
      />
      <div className="space-y-1.5">
        <Label htmlFor={`version-from-${plan.id}`}>Effective from</Label>
        <Input
          id={`version-from-${plan.id}`}
          name="effectiveFrom"
          type="date"
          defaultValue={new Date().toISOString().slice(0, 10)}
          required
          disabled={pending}
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={`version-features-${plan.id}`}>
          Features (one per line)
        </Label>
        <Textarea
          id={`version-features-${plan.id}`}
          name="features"
          defaultValue={version?.features
            .filter((feature) => feature.isIncluded)
            .map((feature) => feature.featureName)
            .join("\n")}
          rows={3}
          disabled={pending}
        />
      </div>
      {error && (
        <p role="alert" className="text-danger text-sm sm:col-span-2">
          {error}
        </p>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={pending}>
          Create version
        </Button>
      </div>
    </form>
  );
}

function AddonsAdmin({
  addons,
  plans,
}: {
  addons: AddonView[];
  plans: PlanView[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const result = await savePricingAddonAction({
      planId: String(data.get("planId") || "") || undefined,
      name: data.get("name"),
      description: data.get("description"),
      pricingType: data.get("pricingType"),
      price: data.get("price"),
      billingCycle: data.get("billingCycle"),
      isActive: data.get("isActive") === "on",
    });
    if (result.kind === "success") {
      toast.success("Add-on saved.");
      router.refresh();
    } else {
      setError(
        "message" in result
          ? (result.message ?? "Check the add-on details.")
          : "Unable to save the add-on.",
      );
    }
    setPending(false);
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-semibold">Optional add-ons</h2>
        <p className="text-secondary mt-1 text-sm">
          Monthly add-ons multiply by 12 for annual billing. Annual add-ons are
          available only with annual packages.
        </p>
      </div>
      <Card className="p-4 sm:p-5">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="addon-name">Add-on name</Label>
            <Input
              id="addon-name"
              name="name"
              required
              maxLength={100}
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="addon-price">Price (INR)</Label>
            <Input
              id="addon-price"
              name="price"
              type="number"
              min="0"
              step="0.01"
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="addon-model">Charge model</Label>
            <select
              id="addon-model"
              name="pricingType"
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
            >
              <option value="FLAT_RATE">Fixed amount</option>
              <option value="PER_STUDENT">Per student</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="addon-cycle">Billing</Label>
            <select
              id="addon-cycle"
              name="billingCycle"
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="ANNUAL">Annual</option>
              <option value="ONE_TIME">One time</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="addon-plan">Package (optional)</Label>
            <select
              id="addon-plan"
              name="planId"
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
            >
              <option value="">All active packages</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              className="accent-primary size-4"
            />
            Available to partners
          </label>
          <div className="sm:col-span-2">
            <Label htmlFor="addon-description">Description (optional)</Label>
            <Textarea
              id="addon-description"
              name="description"
              maxLength={1000}
              rows={2}
              disabled={pending}
            />
          </div>
          {error && (
            <p role="alert" className="text-danger text-sm sm:col-span-2">
              {error}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" disabled={pending}>
              Add add-on
            </Button>
          </div>
        </form>
      </Card>
      {addons.length > 0 && (
        <div className="space-y-2">
          {addons.map((addon) => (
            <Card
              key={addon.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div>
                <p className="text-sm font-medium">{addon.name}</p>
                <p className="text-secondary mt-1 text-xs">
                  {addon.planId
                    ? plans.find((plan) => plan.id === addon.planId)?.name
                    : "All packages"}{" "}
                  · {addon.billingCycle.toLowerCase()} ·{" "}
                  {addon.isActive ? "Available" : "Disabled"}
                </p>
              </div>
              <p className="text-sm font-semibold">
                {formatIndianCurrency(addon.price)}
              </p>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function MoneyInput({
  id,
  name,
  label,
  optional = false,
  defaultValue,
  disabled,
}: {
  id: string;
  name: string;
  label: string;
  optional?: boolean;
  defaultValue?: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type="number"
        min="0"
        step="0.01"
        required={!optional}
        defaultValue={defaultValue}
        disabled={disabled}
      />
    </div>
  );
}

function PercentInput({
  id,
  name,
  label,
  defaultValue = "0",
  disabled,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type="number"
        min="0"
        max="100"
        step="0.01"
        defaultValue={defaultValue}
        disabled={disabled}
      />
    </div>
  );
}
