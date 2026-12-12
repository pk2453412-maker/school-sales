"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, FilePlus2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createQuotationDraftAction } from "@/features/pricing/actions/quotations";
import { calculatePricingAction } from "@/features/pricing/actions/pricing";
import {
  formatIndianCurrency,
  getPricingTypeLabel,
} from "@/features/pricing/pricing.utils";

type QuotationPlan = {
  id: string;
  name: string;
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
  billingCycleOptions: ("MONTHLY" | "ANNUAL")[];
  version: {
    version: number;
    features: {
      featureName: string;
      description: string | null;
      isIncluded: boolean;
    }[];
  };
  addons: {
    id: string;
    name: string;
    description: string | null;
    pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
    price: string;
    billingCycle: "MONTHLY" | "ANNUAL" | "ONE_TIME";
  }[];
};

type CalculationResult = Awaited<ReturnType<typeof calculatePricingAction>>;
type CreateResult = Awaited<ReturnType<typeof createQuotationDraftAction>>;

export function QuotationDraftForm({
  leadId,
  schoolName,
  schoolCity,
  studentCount: initialStudentCount,
  plans,
  allowDiscounts,
  maximumDiscount,
  discountApprovalThreshold,
  timezone,
  optedOut,
  previousQuotationId,
  initialPlanId,
  companyReady,
  termsReady,
}: {
  leadId: string;
  schoolName: string;
  schoolCity: string;
  studentCount: number | null;
  plans: QuotationPlan[];
  allowDiscounts: boolean;
  maximumDiscount: string;
  discountApprovalThreshold: string;
  timezone: string;
  optedOut: boolean;
  previousQuotationId?: string;
  initialPlanId?: string;
  companyReady: boolean;
  termsReady: boolean;
}) {
  const router = useRouter();
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const initialPlan =
    plans.find((plan) => plan.id === initialPlanId) ?? plans[0];
  const [planId, setPlanId] = useState(initialPlan?.id ?? "");
  const [studentCount, setStudentCount] = useState(
    String(initialStudentCount ?? ""),
  );
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">(
    initialPlan?.billingCycleOptions[0] ?? "MONTHLY",
  );
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [discountPercent, setDiscountPercent] = useState("0");
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [followUpType, setFollowUpType] = useState("PRICING_DISCUSSION");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpTime, setFollowUpTime] = useState("10:00");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [estimate, setEstimate] = useState<CalculationResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const requestId = useRef(0);

  const plan = plans.find((item) => item.id === planId);
  const requiresStudentCount =
    plan?.pricingType === "PER_STUDENT" || plan?.pricingType === "HYBRID";
  const billingOptions = plan?.billingCycleOptions ?? [];
  const cycleAvailable = billingOptions.includes(billingCycle);
  const availableAddons = plan?.addons ?? [];

  const calculateEstimate = useCallback(async () => {
    if (!planId || !studentCount) return;
    const currentRequestId = ++requestId.current;
    setPending(true);
    try {
      const result = await calculatePricingAction({
        planId,
        studentCount: Number(studentCount),
        billingCycle,
        addonIds,
        partnerDiscountPercent: discountPercent || "0",
      });
      if (currentRequestId === requestId.current) setEstimate(result);
    } catch {
      if (currentRequestId === requestId.current) {
        setEstimate({
          kind: "error",
          message: "We couldn't calculate this amount. Try again.",
        });
      }
    } finally {
      if (currentRequestId === requestId.current) setPending(false);
    }
  }, [planId, studentCount, billingCycle, addonIds, discountPercent]);

  useEffect(() => {
    if (!planId || !studentCount || !cycleAvailable) {
      requestId.current += 1;
      setPending(false);
      setEstimate(null);
      return;
    }
    requestId.current += 1;
    const timer = window.setTimeout(() => {
      void calculateEstimate();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    planId,
    studentCount,
    billingCycle,
    addonIds,
    discountPercent,
    cycleAvailable,
    calculateEstimate,
  ]);

  function setPackage(nextPlanId: string) {
    const nextPlan = plans.find((item) => item.id === nextPlanId);
    setPlanId(nextPlanId);
    setAddonIds([]);
    if (nextPlan && !nextPlan.billingCycleOptions.includes(billingCycle)) {
      setBillingCycle(nextPlan.billingCycleOptions[0] ?? "MONTHLY");
    }
  }

  function toggleAddon(addonId: string) {
    setAddonIds((current) =>
      current.includes(addonId)
        ? current.filter((value) => value !== addonId)
        : [...current, addonId],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || creating) return;
    setCreating(true);
    setError("");
    const result = await createQuotationDraftAction({
      leadId,
      planId,
      studentCount,
      billingCycle,
      addonIds,
      partnerDiscountPercent: discountPercent || "0",
      previousQuotationId,
      idempotencyKey: idempotencyKey.current,
      scheduleFollowUp,
      followUpType,
      followUpDate: scheduleFollowUp ? followUpDate : undefined,
      followUpTime: scheduleFollowUp ? followUpTime : undefined,
      followUpNotes,
    });
    if (result.kind === "success" || result.kind === "duplicate_submission") {
      toast.success(
        result.kind === "success"
          ? "Quotation draft created."
          : "This quotation draft was already created.",
      );
      router.push(`/partner/leads/${leadId}/quotations/${result.quotationId}`);
      return;
    }
    setError(getCreationError(result));
    setCreating(false);
  }

  if (!plans.length) {
    return (
      <Card className="space-y-2 border-dashed p-5">
        <h2 className="font-semibold">No approved pricing is available</h2>
        <p className="text-secondary text-sm leading-6">
          An administrator must publish a current pricing package before a
          quotation can be created. No example prices are used.
        </p>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(19rem,0.9fr)]">
      <form onSubmit={submit} className="space-y-5">
        <Card className="space-y-4 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <FilePlus2
              className="text-primary mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-semibold">
                {previousQuotationId
                  ? "Create a quotation revision"
                  : "Quotation details"}
              </h2>
              <p className="text-secondary mt-1 text-sm">
                {schoolName} · {schoolCity}
              </p>
              <p className="text-secondary mt-1 text-xs">
                School information and pricing are validated again on the server
                before this draft is saved.
              </p>
            </div>
          </div>
          {!companyReady && (
            <div className="bg-warning/10 text-warning flex gap-2 rounded-lg p-3 text-sm">
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              Company details are not fully configured. You may save a draft,
              but it cannot be issued until an administrator completes the
              quotation settings.
            </div>
          )}
          {!termsReady && (
            <div className="bg-warning/10 text-warning rounded-lg p-3 text-sm">
              Commercial terms are not configured. An administrator must add
              approved terms before this quotation can be issued.
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="quotation-plan">Pricing package</Label>
            <select
              id="quotation-plan"
              value={planId}
              onChange={(event) => setPackage(event.target.value)}
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
              required
            >
              {plans.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            {plan && (
              <p className="text-secondary text-xs">
                {getPricingTypeLabel(plan.pricingType)}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="quotation-students">Students</Label>
              <Input
                id="quotation-students"
                type="number"
                min={1}
                max={500000}
                step={1}
                inputMode="numeric"
                value={studentCount}
                onChange={(event) => setStudentCount(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quotation-cycle">Billing</Label>
              <select
                id="quotation-cycle"
                value={billingCycle}
                onChange={(event) =>
                  setBillingCycle(event.target.value as "MONTHLY" | "ANNUAL")
                }
                className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
                required
              >
                {billingOptions.map((cycle) => (
                  <option key={cycle} value={cycle}>
                    {cycle === "ANNUAL" ? "Annual" : "Monthly"}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {!requiresStudentCount && (
            <p className="text-secondary text-xs">
              Student count is retained for the school quotation but does not
              affect this flat-rate subscription amount.
            </p>
          )}
          {availableAddons.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Optional add-ons</legend>
              {availableAddons.map((addon) => {
                const unavailable =
                  addon.billingCycle === "ANNUAL" && billingCycle !== "ANNUAL";
                return (
                  <label
                    key={addon.id}
                    className={`border-border flex min-h-12 items-start gap-3 rounded-lg border p-3 ${
                      unavailable ? "opacity-55" : "cursor-pointer"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={addonIds.includes(addon.id)}
                      onChange={() => toggleAddon(addon.id)}
                      disabled={unavailable}
                      className="accent-primary mt-1 size-4"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {addon.name}
                      </span>
                      <span className="text-secondary mt-1 block text-xs">
                        {addon.description || addon.billingCycle.toLowerCase()}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}
          {allowDiscounts && (
            <div className="space-y-1.5">
              <Label htmlFor="quotation-discount">Discount request (%)</Label>
              <Input
                id="quotation-discount"
                type="number"
                min={0}
                max={maximumDiscount}
                step="0.01"
                value={discountPercent}
                onChange={(event) => setDiscountPercent(event.target.value)}
              />
              <p className="text-secondary text-xs">
                Requests above {discountApprovalThreshold}% remain in draft for
                administrator approval.
              </p>
            </div>
          )}
        </Card>

        {!optedOut && (
          <Card className="space-y-4 p-4 sm:p-5">
            <label className="flex min-h-8 items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={scheduleFollowUp}
                onChange={(event) => setScheduleFollowUp(event.target.checked)}
                className="accent-primary size-4"
              />
              Schedule an optional follow-up
            </label>
            {scheduleFollowUp && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="quotation-followup-type">
                    Follow-up type
                  </Label>
                  <select
                    id="quotation-followup-type"
                    value={followUpType}
                    onChange={(event) => setFollowUpType(event.target.value)}
                    className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
                  >
                    {[
                      ["PRICING_DISCUSSION", "Pricing discussion"],
                      ["CALL", "Call"],
                      ["EMAIL", "Email"],
                      ["WHATSAPP", "WhatsApp"],
                      ["SCHOOL_VISIT", "School visit"],
                      ["OTHER", "Other"],
                    ].map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="quotation-followup-date">Date</Label>
                    <Input
                      id="quotation-followup-date"
                      type="date"
                      value={followUpDate}
                      onChange={(event) => setFollowUpDate(event.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="quotation-followup-time">Time</Label>
                    <Input
                      id="quotation-followup-time"
                      type="time"
                      value={followUpTime}
                      onChange={(event) => setFollowUpTime(event.target.value)}
                      required
                    />
                  </div>
                </div>
                <p className="text-secondary text-xs">
                  The task will be saved in {timezone}. No message is sent.
                </p>
                <Textarea
                  aria-label="Follow-up notes"
                  value={followUpNotes}
                  onChange={(event) => setFollowUpNotes(event.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Follow-up notes (optional)"
                />
              </>
            )}
          </Card>
        )}

        {error && (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        )}
        <Button
          type="submit"
          disabled={creating || pending || !studentCount || !planId}
        >
          {creating ? "Saving draft…" : "Create quotation draft"}
        </Button>
      </form>

      <Card className="h-fit space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Quotation preview</h2>
          <p className="text-secondary mt-1 text-sm">
            Server-calculated estimate. Creating a draft does not issue or
            accept the quotation.
          </p>
        </div>
        {estimate?.kind === "success" ? (
          <>
            <div className="space-y-3">
              {[
                ["Subscription", estimate.calculation.baseSubscription],
                ["Add-ons", estimate.calculation.addonCharges],
                ["Subtotal", estimate.calculation.subtotal],
                ["Discount", estimate.calculation.discountAmount],
                ["Setup fee", estimate.calculation.setupFee],
                ["Tax", estimate.calculation.taxAmount],
              ].map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-3 text-sm">
                  <span className="text-secondary">{label}</span>
                  <span className="font-medium tabular-nums">
                    {label === "Discount" ? "−" : ""}
                    {formatIndianCurrency(String(amount))}
                  </span>
                </div>
              ))}
              <div className="border-border flex justify-between gap-3 border-t pt-4">
                <span className="font-semibold">Estimated total</span>
                <span className="text-primary text-xl font-semibold tabular-nums">
                  {formatIndianCurrency(estimate.calculation.totalAmount)}
                </span>
              </div>
            </div>
            {estimate.discountStatus === "PENDING" && (
              <p className="bg-warning/10 text-warning rounded-lg p-3 text-sm">
                An administrator must approve this discount before issue.
              </p>
            )}
            <p className="text-secondary text-xs">
              Pricing version {estimate.plan.version}. {schoolName} ·{" "}
              {studentCount} students · {billingCycle.toLowerCase()} billing.
            </p>
          </>
        ) : estimate ? (
          <p
            role="status"
            className="bg-warning/10 text-warning rounded-lg p-3 text-sm"
          >
            {"message" in estimate
              ? (estimate.message ?? "Check your quote inputs.")
              : getCalculationError(estimate.kind)}
          </p>
        ) : (
          <div className="text-secondary flex min-h-36 items-center justify-center rounded-xl border border-dashed p-4 text-center text-sm">
            Select a package and enter a student count to see the estimate.
          </div>
        )}
      </Card>
    </div>
  );
}

function getCalculationError(kind: string) {
  if (kind === "student_count_required") return "Enter the number of students.";
  if (kind === "discount_not_allowed")
    return "Partner discounts are not authorized.";
  if (kind === "discount_exceeds_limit")
    return "The discount exceeds the authorized limit.";
  if (kind === "annual_addon_requires_annual_plan")
    return "An annual add-on requires annual package billing.";
  return "Pricing is unavailable for this selection. Refresh and try again.";
}

function getCreationError(result: CreateResult) {
  if ("message" in result) return result.message ?? "Check the quotation.";
  switch (result.kind) {
    case "no_current_pricing":
      return "No currently effective price is available for this package.";
    case "billing_cycle_unavailable":
      return "That billing cycle is not available for this package.";
    case "invalid_addon":
      return "An add-on is no longer available. Refresh and select again.";
    case "student_count_required":
      return "Enter the number of students.";
    case "annual_addon_requires_annual_plan":
      return "An annual add-on requires annual package billing.";
    case "discount_not_allowed":
      return "Partner discounts are not currently authorized.";
    case "discount_exceeds_limit":
      return "The discount exceeds the administrator-authorized limit.";
    case "invalid_follow_up":
      return "Choose a future follow-up date and time.";
    case "opted_out":
      return "This school has opted out of contact. Remove the follow-up.";
    case "invalid_revision":
      return "The previous quotation is no longer eligible for revision.";
    case "invalid_lead_state":
      return "This school is no longer eligible for a quotation.";
    case "conflict":
      return "The quotation changed. Refresh and try again.";
    case "not_found":
      return "The school or pricing package is no longer available.";
    default:
      return "Unable to create the quotation draft.";
  }
}
