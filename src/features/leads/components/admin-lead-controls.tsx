"use client";

import { useState, useTransition } from "react";
import {
  Archive,
  Clock3,
  LoaderCircle,
  RotateCcw,
  UserRoundCog,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  archiveLeadAction,
  changeLeadOwnershipAction,
  extendLeadOwnershipAction,
  restoreLeadAction,
} from "@/features/leads/actions/admin-leads";

type PartnerOption = {
  id: string;
  partnerCode: string;
  user: { fullName: string };
};

type Operation = "ownership" | "extend" | "archive" | "restore";

export function AdminLeadControls({
  leadId,
  assignedPartnerId,
  assignedPartnerName,
  updatedAt,
  ownershipExpiresAt,
  archived,
  status,
  partners,
}: {
  leadId: string;
  assignedPartnerId: string | null;
  assignedPartnerName: string | null;
  updatedAt: string;
  ownershipExpiresAt: string | null;
  archived: boolean;
  status: string;
  partners: PartnerOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [partnerId, setPartnerId] = useState(assignedPartnerId ?? "");
  const [reason, setReason] = useState("");
  const [extensionReason, setExtensionReason] = useState("");
  const [days, setDays] = useState("30");
  const [operation, setOperation] = useState<Operation | null>(null);
  const [error, setError] = useState("");

  function runOperation() {
    if (!operation) return;
    setError("");
    startTransition(async () => {
      try {
        const result =
          operation === "ownership"
            ? await changeLeadOwnershipAction({
                leadId,
                newPartnerId: partnerId,
                reason,
                expectedUpdatedAt: updatedAt,
              })
            : operation === "extend"
              ? await extendLeadOwnershipAction({
                  leadId,
                  days,
                  reason: extensionReason,
                  expectedUpdatedAt: updatedAt,
                })
              : operation === "archive"
                ? await archiveLeadAction({
                    leadId,
                    expectedUpdatedAt: updatedAt,
                  })
                : await restoreLeadAction({
                    leadId,
                    expectedUpdatedAt: updatedAt,
                  });

        if (result.kind === "success") {
          toast.success(
            operation === "ownership"
              ? "Lead ownership updated."
              : operation === "extend"
                ? "Reservation period extended."
                : operation === "archive"
                  ? "Lead archived."
                  : "Lead restored.",
          );
          setReason("");
          router.refresh();
        } else {
          setError(
            "message" in result
              ? result.message
              : result.kind === "invalid_assignment"
                ? "Choose an active sales partner."
                : result.kind === "conflict"
                  ? "This lead changed. Reload and try again."
                  : "Unable to update this lead.",
          );
        }
      } catch {
        setError("Network error. Please try again.");
      } finally {
        setOperation(null);
      }
    });
  }

  const nextPartnerName =
    partners.find((partner) => partner.id === partnerId)?.user.fullName ??
    (partnerId ? assignedPartnerName : null);

  return (
    <div className="space-y-5">
      {!archived && (
        <>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (partnerId === (assignedPartnerId ?? "")) return;
              if (!reason.trim()) {
                setError("Provide a reason before changing lead ownership.");
                return;
              }
              setOperation("ownership");
            }}
          >
            <div className="flex items-center gap-2">
              <UserRoundCog
                className="text-primary size-4"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold">Assignment</h3>
            </div>
            <label
              htmlFor={`partner-${leadId}`}
              className="grid gap-1.5 text-sm font-medium"
            >
              Sales partner
              <Select
                id={`partner-${leadId}`}
                value={partnerId}
                onChange={(event) => setPartnerId(event.target.value)}
                disabled={pending}
              >
                <option value="">Unassigned</option>
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {partner.user.fullName} · {partner.partnerCode}
                  </option>
                ))}
                {assignedPartnerId &&
                  !partners.some(
                    (partner) => partner.id === assignedPartnerId,
                  ) && (
                    <option value={assignedPartnerId}>
                      {assignedPartnerName ?? "Inactive partner"} · current
                    </option>
                  )}
              </Select>
            </label>
            <div className="grid gap-1.5">
              <Label htmlFor={`ownership-reason-${leadId}`}>
                Reason for assignment or release
              </Label>
              <Textarea
                id={`ownership-reason-${leadId}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                rows={2}
                disabled={pending}
                placeholder="Required for the ownership history"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={pending || partnerId === (assignedPartnerId ?? "")}
              className="w-full"
            >
              Change ownership
            </Button>
          </form>

          {assignedPartnerId && status !== "CLOSED_WON" && (
            <form
              className="border-border space-y-3 border-t pt-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (extensionReason.trim().length < 5) {
                  setError(
                    "Enter a reason of at least 5 characters before extending the reservation.",
                  );
                  return;
                }
                setOperation("extend");
              }}
            >
              <div className="flex items-center gap-2">
                <Clock3 className="text-primary size-4" aria-hidden="true" />
                <h3 className="text-sm font-semibold">Extend reservation</h3>
              </div>
              <label
                htmlFor={`days-${leadId}`}
                className="grid gap-1.5 text-sm font-medium"
              >
                Additional days
                <Input
                  id={`days-${leadId}`}
                  type="number"
                  min={1}
                  max={365}
                  value={days}
                  onChange={(event) => setDays(event.target.value)}
                  disabled={pending}
                />
              </label>
              <label
                htmlFor={`extend-reason-${leadId}`}
                className="grid gap-1.5 text-sm font-medium"
              >
                Reason
                <Textarea
                  id={`extend-reason-${leadId}`}
                  value={extensionReason}
                  onChange={(event) => setExtensionReason(event.target.value)}
                  maxLength={500}
                  rows={2}
                  disabled={pending}
                  placeholder="Required for the ownership history"
                />
              </label>
              <Button
                type="submit"
                variant="outline"
                className="w-full"
                disabled={pending}
              >
                Extend reservation
              </Button>
              {ownershipExpiresAt && (
                <p className="text-secondary text-xs">
                  Current expiry:{" "}
                  {new Date(ownershipExpiresAt).toLocaleDateString("en-IN")}
                </p>
              )}
            </form>
          )}

          {status !== "CLOSED_WON" && (
            <div className="border-border border-t pt-4">
              <Button
                type="button"
                variant="outline"
                className="text-danger w-full"
                disabled={pending}
                onClick={() => setOperation("archive")}
              >
                <Archive className="size-4" aria-hidden="true" />
                Archive invalid lead
              </Button>
            </div>
          )}
        </>
      )}

      {archived && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={pending}
          onClick={() => setOperation("restore")}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Restore lead
        </Button>
      )}

      {error && (
        <p
          role="alert"
          className="bg-danger/10 text-danger rounded-lg p-3 text-sm"
        >
          {error}
        </p>
      )}
      {pending && (
        <p className="sr-only" aria-live="polite">
          Saving administrator lead changes
        </p>
      )}

      <ConfirmationDialog
        open={operation !== null}
        title={
          operation === "ownership"
            ? "Confirm ownership change?"
            : operation === "extend"
              ? "Extend lead reservation?"
              : operation === "archive"
                ? "Archive this lead?"
                : "Restore this lead?"
        }
        description={
          operation === "ownership"
            ? partnerId
              ? `Ownership will be assigned to ${nextPartnerName ?? "the selected partner"}.`
              : "Ownership will be released. It will not be automatically assigned to another partner."
            : operation === "extend"
              ? `Add ${days} days to the current reservation.`
              : operation === "archive"
                ? "The record will be hidden from active lead lists, but retained for audit and duplicate checks."
                : "The lead will return to active administrator lists."
        }
        confirmLabel={pending ? "Saving..." : "Confirm"}
        onClose={() => setOperation(null)}
        onConfirm={runOperation}
      />
      {pending && (
        <LoaderCircle className="sr-only animate-spin" aria-hidden="true" />
      )}
    </div>
  );
}
