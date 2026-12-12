"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type {
  CommissionPaymentType,
  CommissionStatus,
  LeadSource,
  PayoutAccountVerificationStatus,
  PayoutPaymentMethod,
  PayoutStatus,
} from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import {
  createCommissionAdjustmentAction,
  createCommissionRuleAction,
  initializeDefaultCommissionRulesAction,
  reviewCommissionAction,
  runCommissionReconciliationAction,
  saveCommissionPolicyAction,
  toggleCommissionRuleAction,
} from "@/features/commissions/actions/commissions";
import {
  recordPayoutTransferAction,
  revealPayoutAccountAction,
  reviewPayoutAccountAction,
  reviewPayoutRequestAction,
} from "@/features/payouts/actions/payouts";

export type AdminPaymentsTab =
  | "payments"
  | "verification"
  | "rules"
  | "approvals"
  | "payouts"
  | "paid"
  | "adjustments"
  | "reports";

type Props = {
  activeTab: AdminPaymentsTab;
  policy: {
    renewalCommissionEnabled: boolean;
    excludeTaxesFromCommission: boolean;
    autoApproveCommissions: boolean;
    minimumPayoutAmount: string;
    payoutScheduleNote: string;
    supportedPayoutMethods: string[];
    requireVerifiedPayoutAccount: boolean;
  };
  clientPayments: {
    id: string;
    paymentCode: string;
    schoolName: string;
    registrationCode: string;
    amount: string;
    currency: string;
    paymentMethod: string;
    transactionReference: string | null;
    verificationStatus: string;
    paymentDate: string;
  }[];
  commissionRules: {
    id: string;
    name: string;
    leadSource: LeadSource | null;
    partnerLabel: string | null;
    planLabel: string | null;
    rate: string;
    priority: number;
    applicablePaymentType: CommissionPaymentType;
    isActive: boolean;
    effectiveFrom: string;
    effectiveUntil: string | null;
  }[];
  commissions: {
    id: string;
    commissionCode: string;
    partnerName: string;
    partnerCode: string;
    schoolName: string;
    clientCode: string;
    eligibleAmount: string;
    commissionRateSnapshot: string;
    commissionAmount: string;
    currency: string;
    leadSourceSnapshot: LeadSource;
    status: CommissionStatus;
    createdAt: string;
  }[];
  payoutAccounts: {
    id: string;
    partnerName: string;
    partnerCode: string;
    accountHolderName: string;
    bankName: string;
    maskedAccountNumber: string;
    maskedUpiId: string | null;
    ifscCode: string;
    verificationStatus: PayoutAccountVerificationStatus;
    createdAt: string;
  }[];
  payoutRequests: {
    id: string;
    payoutCode: string;
    partnerName: string;
    partnerCode: string;
    requestedAmount: string;
    currency: string;
    status: PayoutStatus;
    requestedAt: string;
    accountSummary: string;
  }[];
  paidPayouts: {
    id: string;
    payoutCode: string;
    partnerName: string;
    partnerCode: string;
    amount: string;
    currency: string;
    paymentMethod: PayoutPaymentMethod;
    transactionReference: string;
    paidAt: string;
    recordedByName: string;
  }[];
  adjustments: {
    id: string;
    commissionCode: string;
    partnerName: string;
    adjustmentAmount: string;
    adjustmentType: string;
    reason: string;
    createdByName: string;
    createdAt: string;
  }[];
  partners: { id: string; label: string }[];
  pricingPlans: { id: string; name: string }[];
  encryptionConfigured: boolean;
};

const TABS: { key: AdminPaymentsTab; label: string }[] = [
  { key: "payments", label: "Client Payments" },
  { key: "verification", label: "Pending Verification" },
  { key: "rules", label: "Commission Rules" },
  { key: "approvals", label: "Commission Approvals" },
  { key: "payouts", label: "Payout Requests" },
  { key: "paid", label: "Paid Payouts" },
  { key: "adjustments", label: "Refunds & Adjustments" },
  { key: "reports", label: "Financial Reports" },
];

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

export function AdminPaymentsClient(props: Props) {
  const { activeTab } = props;

  const [policyState, policyAction, policyPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => saveCommissionPolicyAction(prev, fd), INITIAL_FEEDBACK);
  const [ruleState, ruleAction, rulePending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => createCommissionRuleAction(prev, fd), INITIAL_FEEDBACK);
  const [commState, commAction, commPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => reviewCommissionAction(prev, fd), INITIAL_FEEDBACK);
  const [adjState, adjAction, adjPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => createCommissionAdjustmentAction(prev, fd), INITIAL_FEEDBACK);
  const [accState, accAction, accPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => reviewPayoutAccountAction(prev, fd), INITIAL_FEEDBACK);
  const [payoutState, payoutAction, payoutPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => reviewPayoutRequestAction(prev, fd), INITIAL_FEEDBACK);
  const [transferState, transferAction, transferPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => recordPayoutTransferAction(prev, fd), INITIAL_FEEDBACK);

  const [initMsg, setInitMsg] = useState("");
  const [reconcileSummary, setReconcileSummary] = useState<string>("");
  const [revealedAccount, setRevealedAccount] = useState<{
    id: string;
    accountHolderName: string;
    bankName: string;
    ifscCode: string;
    accountNumber: string;
    upiId: string | null;
  } | null>(null);
  const [revealError, setRevealError] = useState("");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");

  async function handleInitRules() {
    setInitMsg("");
    const res = await initializeDefaultCommissionRulesAction();
    setInitMsg(res.success ?? res.error ?? "");
  }

  async function handleReconcile() {
    setReconcileSummary("Running commission reconciliation...");
    const res = await runCommissionReconciliationAction();
    const r = res.report;
    setReconcileSummary(
      `Checked ${r.checkedPayments} verified payments: created ${r.generated}, already present ${r.alreadyPresent}, awaiting client conversion ${r.skippedAwaitingClient}, missing rule ${r.skippedNoRule}, reversals processed ${r.reversalsProcessed}, errors ${r.errors}.`,
    );
  }

  async function handleRevealAccount(accountId: string) {
    setRevealError("");
    const res = await revealPayoutAccountAction(accountId);
    if (res.kind !== "success") {
      setRevealError(
        res.kind === "encryption_not_configured"
          ? "ENCRYPTION_KEY is missing on server configuration."
          : "Unable to reveal payout account.",
      );
      return;
    }
    setRevealedAccount({
      id: accountId,
      accountHolderName: res.accountHolderName,
      bankName: res.bankName,
      ifscCode: res.ifscCode,
      accountNumber: res.accountNumber,
      upiId: res.upiId,
    });
  }

  const today = new Date().toISOString().slice(0, 10);
  const pendingVerificationPayments = props.clientPayments.filter((p) =>
    ["REPORTED", "UNDER_REVIEW"].includes(p.verificationStatus),
  );
  const querySuffix = `${reportFrom ? `&from=${encodeURIComponent(reportFrom)}` : ""}${reportTo ? `&to=${encodeURIComponent(reportTo)}` : ""}`;

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <nav
        aria-label="Payments management sections"
        className="border-border flex flex-wrap gap-1.5 border-b pb-3"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={`/admin/payments?tab=${tab.key}`}
            className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === tab.key
                ? "bg-primary text-white"
                : "border-border bg-card text-secondary hover:text-foreground border"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {/* TAB 1: Client Payments */}
      {activeTab === "payments" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">
                School Subscription Payments ({props.clientPayments.length})
              </h2>
              <p className="text-secondary text-xs">
                Incoming school subscription collections. Partner commission
                payouts are managed separately under Payout Requests.
              </p>
            </div>
            <a
              href="/api/admin/reports/export?type=payments"
              className="text-primary inline-flex items-center gap-1 text-xs font-medium underline"
            >
              <Download className="size-3.5" />
              Export Payments CSV
            </a>
          </div>
          {props.clientPayments.length > 0 ? (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-border bg-muted/40 border-b text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Payment</th>
                    <th className="px-4 py-3 font-medium">School</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Method &amp; Ref</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {props.clientPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium">{p.paymentCode}</td>
                      <td className="px-4 py-3">
                        <p>{p.schoolName}</p>
                        <p className="text-secondary text-xs">
                          {p.registrationCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatIndianCurrency(p.amount)}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {p.paymentMethod}
                        {p.transactionReference
                          ? ` · ${p.transactionReference}`
                          : ""}
                      </td>
                      <td className="px-4 py-3">
                        <Badge>{p.verificationStatus}</Badge>
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {new Date(p.paymentDate).toLocaleDateString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <Card className="p-5">
              <p className="text-secondary text-sm">
                No school subscription payments recorded yet.
              </p>
            </Card>
          )}
        </section>
      )}

      {/* TAB 2: Pending Verification */}
      {activeTab === "verification" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">
                Payments Pending Verification (
                {pendingVerificationPayments.length})
              </h2>
              <p className="text-secondary text-xs">
                Verify actual funds and conversion details in the Payment
                Verification workspace.
              </p>
            </div>
            <Link
              href="/admin/clients/verification"
              className="bg-primary inline-flex min-h-9 items-center rounded-lg px-4 text-xs font-medium text-white"
            >
              Open Full Verification Queue
            </Link>
          </div>
          {pendingVerificationPayments.length > 0 ? (
            <Card className="divide-border divide-y">
              {pendingVerificationPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {p.paymentCode} &middot; {p.schoolName}
                    </p>
                    <p className="text-secondary text-xs">
                      {formatIndianCurrency(p.amount)} via {p.paymentMethod}{" "}
                      {p.transactionReference
                        ? `(${p.transactionReference})`
                        : ""}
                    </p>
                  </div>
                  <Link
                    href="/admin/clients/verification"
                    className="text-primary text-xs font-medium underline"
                  >
                    Verify Payment
                  </Link>
                </div>
              ))}
            </Card>
          ) : (
            <Card className="flex items-center gap-2 p-5 text-sm">
              <CheckCircle2 className="text-success size-4" />
              <span className="text-secondary">
                No reported client payments awaiting verification.
              </span>
            </Card>
          )}
        </section>
      )}

      {/* TAB 3: Commission Rules & Policy */}
      {activeTab === "rules" && (
        <div className="space-y-6">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">
                  Commission &amp; Payout Policy
                </h2>
                <p className="text-secondary text-xs">
                  Controls renewal commission eligibility, tax exclusion,
                  minimum payout threshold, and allowed payout methods.
                </p>
              </div>
              {props.commissionRules.length === 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleInitRules}
                >
                  Initialize Suggested Rules (30% / 15% / 5%)
                </Button>
              )}
            </div>
            {initMsg && (
              <p className="text-primary text-sm" role="status">
                {initMsg}
              </p>
            )}

            <form action={policyAction} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    name="excludeTaxesFromCommission"
                    defaultChecked={props.policy.excludeTaxesFromCommission}
                    className="mt-0.5 size-4"
                  />
                  <span>
                    <strong className="block font-medium">
                      Exclude taxes from commission base
                    </strong>
                    <span className="text-secondary text-xs">
                      Deduct proportional GST/tax before applying commission
                      rate.
                    </span>
                  </span>
                </label>
                <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    name="renewalCommissionEnabled"
                    defaultChecked={props.policy.renewalCommissionEnabled}
                    className="mt-0.5 size-4"
                  />
                  <span>
                    <strong className="block font-medium">
                      Enable renewal commissions
                    </strong>
                    <span className="text-secondary text-xs">
                      Off by default unless explicitly authorized by policy.
                    </span>
                  </span>
                </label>
                <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    name="autoApproveCommissions"
                    defaultChecked={props.policy.autoApproveCommissions}
                    className="mt-0.5 size-4"
                  />
                  <span>
                    <strong className="block font-medium">
                      Auto-approve generated commissions
                    </strong>
                    <span className="text-secondary text-xs">
                      Keep unchecked to require manual administrator approval.
                    </span>
                  </span>
                </label>
                <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    name="requireVerifiedPayoutAccount"
                    defaultChecked={props.policy.requireVerifiedPayoutAccount}
                    className="mt-0.5 size-4"
                  />
                  <span>
                    <strong className="block font-medium">
                      Require verified bank/UPI account
                    </strong>
                    <span className="text-secondary text-xs">
                      Prevent payout requests until admin verifies bank account.
                    </span>
                  </span>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="min-payout">
                    Minimum Payout Amount (INR)
                  </Label>
                  <Input
                    id="min-payout"
                    name="minimumPayoutAmount"
                    type="number"
                    step="0.01"
                    min="1"
                    defaultValue={props.policy.minimumPayoutAmount}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="payout-note">
                    Payout Processing Policy Note
                  </Label>
                  <Input
                    id="payout-note"
                    name="payoutScheduleNote"
                    defaultValue={props.policy.payoutScheduleNote}
                    maxLength={400}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Supported Payout Methods</Label>
                <div className="flex flex-wrap gap-4 text-xs">
                  {(
                    [
                      "BANK_TRANSFER",
                      "NEFT",
                      "IMPS",
                      "RTGS",
                      "UPI",
                      "OTHER",
                    ] as const
                  ).map((method) => (
                    <label key={method} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        name="supportedPayoutMethods"
                        value={method}
                        defaultChecked={props.policy.supportedPayoutMethods.includes(
                          method,
                        )}
                      />
                      <span>{method.replaceAll("_", " ")}</span>
                    </label>
                  ))}
                </div>
              </div>

              {policyState?.error && (
                <p className="text-danger text-sm">{policyState.error}</p>
              )}
              {policyState?.success && (
                <p className="text-success text-sm">{policyState.success}</p>
              )}
              <Button type="submit" disabled={policyPending}>
                {policyPending ? "Saving..." : "Save Policy"}
              </Button>
            </form>
          </Card>

          <Card className="space-y-4 p-5">
            <h3 className="font-semibold">Create Commission Rule</h3>
            <p className="text-secondary text-xs">
              More specific scopes (Partner + Plan &gt; Partner &gt; Plan &gt;
              Lead Source &gt; Default) take precedence. Overlapping active
              rules for the same scope are rejected.
            </p>
            <form action={ruleAction} className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="rule-name">Rule Name</Label>
                <Input
                  id="rule-name"
                  name="name"
                  required
                  minLength={2}
                  placeholder="e.g. Self-Generated Launch Rate"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-rate">Commission Rate (%)</Label>
                <Input
                  id="rule-rate"
                  name="rate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="100"
                  required
                  placeholder="30.00"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-priority">Priority (Lower wins)</Label>
                <Input
                  id="rule-priority"
                  name="priority"
                  type="number"
                  defaultValue={100}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-source">Lead Source (Optional)</Label>
                <Select id="rule-source" name="leadSource" defaultValue="">
                  <option value="">Any Source</option>
                  <option value="SELF_GENERATED">Self Generated</option>
                  <option value="COMPANY_ASSIGNED">Company Assigned</option>
                  <option value="REFERRAL">Referral Only</option>
                  <option value="WEBSITE_ENQUIRY">Website Enquiry</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-partner">
                  Partner Specific (Optional)
                </Label>
                <Select id="rule-partner" name="partnerId" defaultValue="">
                  <option value="">All Partners</option>
                  {props.partners.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-plan">Pricing Plan (Optional)</Label>
                <Select id="rule-plan" name="pricingPlanId" defaultValue="">
                  <option value="">All Plans</option>
                  {props.pricingPlans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-pay-type">Payment Scope</Label>
                <Select
                  id="rule-pay-type"
                  name="applicablePaymentType"
                  defaultValue="INITIAL"
                >
                  <option value="INITIAL">Initial Subscription Payments</option>
                  <option value="RENEWAL">Renewal Payments</option>
                  <option value="ALL">All Payments</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-from">Effective From</Label>
                <Input
                  id="rule-from"
                  name="effectiveFrom"
                  type="date"
                  defaultValue={today}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-until">Effective Until (Optional)</Label>
                <Input id="rule-until" name="effectiveUntil" type="date" />
              </div>

              <div className="space-y-2 sm:col-span-3">
                {ruleState?.error && (
                  <p className="text-danger text-sm">{ruleState.error}</p>
                )}
                {ruleState?.success && (
                  <p className="text-success text-sm">{ruleState.success}</p>
                )}
                <Button type="submit" disabled={rulePending}>
                  {rulePending ? "Creating..." : "Create Commission Rule"}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-border bg-muted/40 border-b text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Rule</th>
                  <th className="px-4 py-3 font-medium">Scope</th>
                  <th className="px-4 py-3 font-medium">Rate</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {props.commissionRules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="px-4 py-3 font-medium">{rule.name}</td>
                    <td className="text-secondary px-4 py-3 text-xs">
                      {[
                        rule.leadSource ?? "Any source",
                        rule.partnerLabel ?? "All partners",
                        rule.planLabel ?? "All plans",
                        rule.applicablePaymentType,
                      ].join(" · ")}
                    </td>
                    <td className="px-4 py-3 font-semibold">{rule.rate}%</td>
                    <td className="px-4 py-3 tabular-nums">{rule.priority}</td>
                    <td className="text-secondary px-4 py-3 text-xs">
                      {new Date(rule.effectiveFrom).toLocaleDateString("en-IN")}{" "}
                      –{" "}
                      {rule.effectiveUntil
                        ? new Date(rule.effectiveUntil).toLocaleDateString(
                            "en-IN",
                          )
                        : "Ongoing"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          rule.isActive
                            ? "bg-success/10 text-success"
                            : "bg-muted text-secondary"
                        }
                      >
                        {rule.isActive ? "Active" : "Disabled"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <form action={toggleCommissionRuleAction}>
                        <input type="hidden" name="ruleId" value={rule.id} />
                        <input
                          type="hidden"
                          name="isActive"
                          value={String(!rule.isActive)}
                        />
                        <Button type="submit" variant="outline" size="sm">
                          {rule.isActive ? "Disable" : "Enable"}
                        </Button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* TAB 4: Commission Approvals & Reconciliation */}
      {activeTab === "approvals" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Commission Approvals &amp; Reconciliation
              </h2>
              <p className="text-secondary text-xs">
                Commissions are generated idempotently only from verified client
                subscription payments.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleReconcile}
              className="gap-1.5"
            >
              <RefreshCw className="size-4" />
              Run Reconciliation Check
            </Button>
          </div>

          {reconcileSummary && (
            <Card className="border-primary/30 bg-primary/5 p-3.5 text-xs">
              <p role="status" className="font-medium">
                {reconcileSummary}
              </p>
            </Card>
          )}
          {commState?.error && (
            <p className="text-danger text-sm">{commState.error}</p>
          )}
          {commState?.success && (
            <p className="text-success text-sm">{commState.success}</p>
          )}

          {props.commissions.length > 0 ? (
            <div className="space-y-3">
              {props.commissions.map((c) => (
                <Card key={c.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {c.commissionCode} &middot; {c.partnerName} (
                        {c.partnerCode})
                      </p>
                      <p className="text-secondary text-xs">
                        {c.schoolName} ({c.clientCode}) &middot; Source:{" "}
                        {c.leadSourceSnapshot} &middot; Rate:{" "}
                        {c.commissionRateSnapshot}% on{" "}
                        {formatIndianCurrency(c.eligibleAmount)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold tabular-nums">
                        {formatIndianCurrency(c.commissionAmount)}
                      </p>
                      <Badge>{c.status}</Badge>
                    </div>
                  </div>
                  {c.status === "PENDING_APPROVAL" && (
                    <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
                      <form action={commAction}>
                        <input type="hidden" name="commissionId" value={c.id} />
                        <input type="hidden" name="decision" value="APPROVE" />
                        <Button type="submit" size="sm" disabled={commPending}>
                          Approve Commission
                        </Button>
                      </form>
                      <form
                        action={commAction}
                        className="flex flex-1 flex-wrap items-center gap-2"
                      >
                        <input type="hidden" name="commissionId" value={c.id} />
                        <input type="hidden" name="decision" value="REJECT" />
                        <Input
                          name="reason"
                          placeholder="Rejection reason if rejecting..."
                          className="min-w-44 flex-1"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="danger"
                          disabled={commPending}
                        >
                          Reject
                        </Button>
                      </form>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-5">
              <p className="text-secondary text-sm">
                No commission transactions generated yet.
              </p>
            </Card>
          )}
        </section>
      )}

      {/* TAB 5: Payout Requests & Bank Account Verification */}
      {activeTab === "payouts" && (
        <div className="space-y-8">
          {/* Payout Accounts Verification */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">
              Partner Payout Accounts ({props.payoutAccounts.length})
            </h2>
            {!props.encryptionConfigured && (
              <p className="text-warning text-xs">
                ENCRYPTION_KEY is not configured; full bank reveal is
                unavailable until configured.
              </p>
            )}
            {accState?.error && (
              <p className="text-danger text-sm">{accState.error}</p>
            )}
            {accState?.success && (
              <p className="text-success text-sm">{accState.success}</p>
            )}
            {revealError && (
              <p className="text-danger text-sm">{revealError}</p>
            )}

            {revealedAccount && (
              <Card className="border-primary/40 bg-primary/5 space-y-1.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">
                    Audited Payout Details Revealed
                  </strong>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setRevealedAccount(null)}
                  >
                    Hide
                  </Button>
                </div>
                <p>Account Holder: {revealedAccount.accountHolderName}</p>
                <p>Bank: {revealedAccount.bankName}</p>
                <p>IFSC: {revealedAccount.ifscCode}</p>
                <p className="font-mono font-semibold">
                  Account No: {revealedAccount.accountNumber}
                </p>
                {revealedAccount.upiId && (
                  <p className="font-mono">UPI ID: {revealedAccount.upiId}</p>
                )}
              </Card>
            )}

            {props.payoutAccounts.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">
                {props.payoutAccounts.map((acc) => (
                  <Card key={acc.id} className="space-y-3 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {acc.partnerName} ({acc.partnerCode})
                        </p>
                        <p className="text-secondary text-xs">
                          {acc.accountHolderName} &middot; {acc.bankName}{" "}
                          &middot; {acc.maskedAccountNumber} &middot; IFSC{" "}
                          {acc.ifscCode}
                        </p>
                        {acc.maskedUpiId && (
                          <p className="text-secondary text-xs">
                            UPI: {acc.maskedUpiId}
                          </p>
                        )}
                      </div>
                      <Badge>{acc.verificationStatus}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRevealAccount(acc.id)}
                        className="gap-1"
                      >
                        <Eye className="size-3.5" />
                        Reveal Details
                      </Button>
                      {acc.verificationStatus !== "VERIFIED" && (
                        <form action={accAction}>
                          <input
                            type="hidden"
                            name="accountId"
                            value={acc.id}
                          />
                          <input type="hidden" name="decision" value="VERIFY" />
                          <Button
                            type="submit"
                            size="sm"
                            disabled={accPending}
                            className="gap-1"
                          >
                            <ShieldCheck className="size-3.5" />
                            Verify
                          </Button>
                        </form>
                      )}
                      {acc.verificationStatus !== "REJECTED" && (
                        <form action={accAction} className="flex gap-1.5">
                          <input
                            type="hidden"
                            name="accountId"
                            value={acc.id}
                          />
                          <input type="hidden" name="decision" value="REJECT" />
                          <Input
                            name="reason"
                            placeholder="Rejection reason"
                            className="h-8 text-xs"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            variant="danger"
                            disabled={accPending}
                          >
                            Reject
                          </Button>
                        </form>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="p-5">
                <p className="text-secondary text-sm">
                  No partner payout accounts submitted yet.
                </p>
              </Card>
            )}
          </section>

          {/* Payout Requests Queue */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">
                Payout Requests ({props.payoutRequests.length})
              </h2>
              <p className="text-secondary text-xs">
                Approve requests and mark as PAID only after manual bank or UPI
                transfer confirmation.
              </p>
            </div>
            {payoutState?.error && (
              <p className="text-danger text-sm">{payoutState.error}</p>
            )}
            {payoutState?.success && (
              <p className="text-success text-sm">{payoutState.success}</p>
            )}
            {transferState?.error && (
              <p className="text-danger text-sm">{transferState.error}</p>
            )}
            {transferState?.success && (
              <p className="text-success text-sm">{transferState.success}</p>
            )}

            {props.payoutRequests.length > 0 ? (
              <div className="space-y-4">
                {props.payoutRequests.map((req) => (
                  <Card key={req.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {req.payoutCode} &middot; {req.partnerName} (
                          {req.partnerCode})
                        </p>
                        <p className="text-secondary text-xs">
                          Requested{" "}
                          {new Date(req.requestedAt).toLocaleDateString(
                            "en-IN",
                          )}{" "}
                          &middot; {req.accountSummary}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-semibold tabular-nums">
                          {formatIndianCurrency(req.requestedAmount)}
                        </p>
                        <Badge>{req.status}</Badge>
                      </div>
                    </div>

                    {[
                      "REQUESTED",
                      "UNDER_REVIEW",
                      "APPROVED",
                      "PROCESSING",
                    ].includes(req.status) && (
                      <div className="border-border space-y-3 border-t pt-3">
                        <div className="flex flex-wrap gap-2">
                          {req.status === "REQUESTED" && (
                            <form action={payoutAction}>
                              <input
                                type="hidden"
                                name="payoutRequestId"
                                value={req.id}
                              />
                              <input
                                type="hidden"
                                name="nextStatus"
                                value="UNDER_REVIEW"
                              />
                              <Button
                                type="submit"
                                size="sm"
                                variant="outline"
                                disabled={payoutPending}
                              >
                                Mark Under Review
                              </Button>
                            </form>
                          )}
                          {["REQUESTED", "UNDER_REVIEW"].includes(
                            req.status,
                          ) && (
                            <form action={payoutAction}>
                              <input
                                type="hidden"
                                name="payoutRequestId"
                                value={req.id}
                              />
                              <input
                                type="hidden"
                                name="nextStatus"
                                value="APPROVED"
                              />
                              <Button
                                type="submit"
                                size="sm"
                                disabled={payoutPending}
                              >
                                Approve Request
                              </Button>
                            </form>
                          )}
                          {req.status === "APPROVED" && (
                            <form action={payoutAction}>
                              <input
                                type="hidden"
                                name="payoutRequestId"
                                value={req.id}
                              />
                              <input
                                type="hidden"
                                name="nextStatus"
                                value="PROCESSING"
                              />
                              <Button
                                type="submit"
                                size="sm"
                                variant="outline"
                                disabled={payoutPending}
                              >
                                Mark Processing
                              </Button>
                            </form>
                          )}
                          <form action={payoutAction} className="flex gap-1.5">
                            <input
                              type="hidden"
                              name="payoutRequestId"
                              value={req.id}
                            />
                            <input
                              type="hidden"
                              name="nextStatus"
                              value="REJECTED"
                            />
                            <Input
                              name="reason"
                              placeholder="Reason if rejecting..."
                              className="h-8 text-xs"
                            />
                            <Button
                              type="submit"
                              size="sm"
                              variant="danger"
                              disabled={payoutPending}
                            >
                              Reject &amp; Release Balance
                            </Button>
                          </form>
                        </div>

                        {["APPROVED", "PROCESSING"].includes(req.status) && (
                          <form
                            action={transferAction}
                            className="border-border bg-muted/30 grid gap-2 rounded-lg border p-3 sm:grid-cols-5 sm:items-end"
                          >
                            <input
                              type="hidden"
                              name="payoutRequestId"
                              value={req.id}
                            />
                            <div className="space-y-1">
                              <Label className="text-xs">Method</Label>
                              <Select name="paymentMethod" defaultValue="NEFT">
                                <option value="BANK_TRANSFER">
                                  Bank Transfer
                                </option>
                                <option value="NEFT">NEFT</option>
                                <option value="IMPS">IMPS</option>
                                <option value="RTGS">RTGS</option>
                                <option value="UPI">UPI</option>
                                <option value="OTHER">Other</option>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">UTR / Ref No.</Label>
                              <Input
                                name="transactionReference"
                                required
                                minLength={3}
                                placeholder="Bank UTR / UPI ref"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Paid Date</Label>
                              <Input
                                name="paidAt"
                                type="date"
                                defaultValue={today}
                                max={today}
                                required
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Notes</Label>
                              <Input name="notes" placeholder="Optional note" />
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              disabled={transferPending}
                            >
                              {transferPending
                                ? "Saving..."
                                : "Confirm Transfer Paid"}
                            </Button>
                          </form>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="p-5">
                <p className="text-secondary text-sm">
                  No payout requests submitted yet.
                </p>
              </Card>
            )}
          </section>
        </div>
      )}

      {/* TAB 6: Paid Payouts History */}
      {activeTab === "paid" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              Recorded Partner Payout Transfers ({props.paidPayouts.length})
            </h2>
            <a
              href="/api/admin/reports/export?type=payouts"
              className="text-primary inline-flex items-center gap-1 text-xs font-medium underline"
            >
              <Download className="size-3.5" />
              Export Payouts CSV
            </a>
          </div>
          {props.paidPayouts.length > 0 ? (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-border bg-muted/40 border-b text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Payout Code</th>
                    <th className="px-4 py-3 font-medium">Partner</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Method &amp; UTR</th>
                    <th className="px-4 py-3 font-medium">Paid At</th>
                    <th className="px-4 py-3 font-medium">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {props.paidPayouts.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-medium">{t.payoutCode}</td>
                      <td className="px-4 py-3">
                        {t.partnerName} ({t.partnerCode})
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatIndianCurrency(t.amount)}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {t.paymentMethod} &middot; {t.transactionReference}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {new Date(t.paidAt).toLocaleDateString("en-IN")}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {t.recordedByName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <Card className="p-5">
              <p className="text-secondary text-sm">
                No completed partner payouts recorded yet.
              </p>
            </Card>
          )}
        </section>
      )}

      {/* TAB 7: Refunds & Commission Adjustments */}
      {activeTab === "adjustments" && (
        <div className="space-y-6">
          <Card className="space-y-4 p-5">
            <h2 className="text-lg font-semibold">
              Record Auditable Commission Adjustment
            </h2>
            <p className="text-secondary text-xs">
              Historical commission entries are never overwritten or deleted.
              Positive amounts add bonuses; negative amounts record partial
              refunds or recoveries.
            </p>
            <form action={adjAction} className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="adj-comm">Commission Transaction</Label>
                <Select id="adj-comm" name="commissionTransactionId" required>
                  <option value="">Select commission...</option>
                  {props.commissions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.commissionCode} — {c.partnerName} (
                      {formatIndianCurrency(c.commissionAmount)})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="adj-type">Adjustment Type</Label>
                <Select
                  id="adj-type"
                  name="adjustmentType"
                  defaultValue="MANUAL_CORRECTION"
                >
                  <option value="PARTIAL_REFUND">Partial Refund</option>
                  <option value="PAYMENT_REVERSAL">Payment Reversal</option>
                  <option value="MANUAL_CORRECTION">Manual Correction</option>
                  <option value="RECOVERY">Recovery Balance</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="adj-amount">Amount (+ / - INR)</Label>
                <Input
                  id="adj-amount"
                  name="adjustmentAmount"
                  type="number"
                  step="0.01"
                  required
                  placeholder="-500.00"
                />
              </div>
              <div className="space-y-1 sm:col-span-3">
                <Label htmlFor="adj-reason">Audit Reason</Label>
                <Input
                  id="adj-reason"
                  name="reason"
                  required
                  minLength={3}
                  placeholder="Reason recorded permanently on ledger"
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={adjPending} className="w-full">
                  {adjPending ? "Recording..." : "Record Adjustment"}
                </Button>
              </div>
            </form>
            {adjState?.error && (
              <p className="text-danger text-sm">{adjState.error}</p>
            )}
            {adjState?.success && (
              <p className="text-success text-sm">{adjState.success}</p>
            )}
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-border bg-muted/40 border-b text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Commission</th>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {props.adjustments.length > 0 ? (
                  props.adjustments.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-medium">
                        {a.commissionCode}
                      </td>
                      <td className="px-4 py-3">{a.partnerName}</td>
                      <td className="px-4 py-3 text-xs">
                        {a.adjustmentType.replaceAll("_", " ")}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatIndianCurrency(a.adjustmentAmount)}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {a.reason}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {a.createdByName} &middot;{" "}
                        {new Date(a.createdAt).toLocaleDateString("en-IN")}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="text-secondary px-4 py-5 text-sm"
                    >
                      No adjustments or refunds recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* TAB 8: Financial & Operational CSV Reports */}
      {activeTab === "reports" && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">
              Authorized Business Exports
            </h2>
            <p className="text-secondary text-xs">
              Formula-injection protected CSV exports excluding raw bank account
              numbers and authentication credentials.
            </p>
          </div>
          <Card className="grid gap-3 p-4 sm:max-w-lg sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="rep-from">From Date (Optional)</Label>
              <Input
                id="rep-from"
                type="date"
                value={reportFrom}
                onChange={(e) => setReportFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rep-to">To Date (Optional)</Label>
              <Input
                id="rep-to"
                type="date"
                value={reportTo}
                onChange={(e) => setReportTo(e.target.value)}
              />
            </div>
          </Card>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { type: "leads", title: "School Leads Report" },
              { type: "partners", title: "Partner Performance Report" },
              { type: "clients", title: "Client Acquisition Report" },
              { type: "payments", title: "Verified Payments Report" },
              { type: "commissions", title: "Commission Report" },
              { type: "payouts", title: "Partner Payouts Report" },
              { type: "subscriptions", title: "Subscriptions Report" },
              { type: "onboarding", title: "Onboarding Report" },
            ].map((rep) => (
              <Card
                key={rep.type}
                className="flex flex-col justify-between gap-3 p-4"
              >
                <p className="font-medium">{rep.title}</p>
                <a
                  href={`/api/admin/reports/export?type=${rep.type}${querySuffix}`}
                  className="border-border bg-muted/40 hover:bg-muted inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
                >
                  <Download className="size-3.5" />
                  Download CSV
                </a>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
