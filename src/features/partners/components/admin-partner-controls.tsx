"use client";

import { useActionState, useRef, useState } from "react";
import { ShieldAlert, Target, MapPin } from "lucide-react";
import type { AccountStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  assignPartnerTargetAction,
  updatePartnerStatusAdminAction,
  updatePartnerTerritoryAdminAction,
} from "@/features/partners/actions/partners";

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

export function AdminPartnerControls({
  partnerId,
  partnerName,
  currentStatus,
  city,
  district,
  state,
}: {
  partnerId: string;
  partnerName: string;
  currentStatus: AccountStatus;
  city: string | null;
  district: string | null;
  state: string | null;
}) {
  const [statusState, statusAction, statusPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => updatePartnerStatusAdminAction(prev, fd), INITIAL_FEEDBACK);
  const [territoryState, territoryAction, territoryPending] = useActionState<
    ActionFeedback,
    FormData
  >(
    (prev, fd) => updatePartnerTerritoryAdminAction(prev, fd),
    INITIAL_FEEDBACK,
  );
  const [targetState, targetAction, targetPending] = useActionState<
    ActionFeedback,
    FormData
  >((prev, fd) => assignPartnerTargetAction(prev, fd), INITIAL_FEEDBACK);

  const [selectedStatus, setSelectedStatus] =
    useState<AccountStatus>(currentStatus);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const statusFormRef = useRef<HTMLFormElement>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthEnd = new Date(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
    0,
  )
    .toISOString()
    .slice(0, 10);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Territory Form */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <MapPin className="text-primary size-4" />
          <h3 className="font-semibold">Territory Assignment</h3>
        </div>
        <form action={territoryAction} className="space-y-3">
          <input type="hidden" name="partnerId" value={partnerId} />
          <div className="space-y-1">
            <Label htmlFor="partner-city">City</Label>
            <Input id="partner-city" name="city" defaultValue={city ?? ""} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="partner-district">District</Label>
            <Input
              id="partner-district"
              name="district"
              defaultValue={district ?? ""}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="partner-state">State</Label>
            <Input id="partner-state" name="state" defaultValue={state ?? ""} />
          </div>
          {territoryState?.error && (
            <p className="text-danger text-xs">{territoryState.error}</p>
          )}
          {territoryState?.success && (
            <p className="text-success text-xs">{territoryState.success}</p>
          )}
          <Button type="submit" disabled={territoryPending} className="w-full">
            {territoryPending ? "Saving..." : "Save Territory"}
          </Button>
        </form>
      </Card>

      {/* Account Status Control */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="text-warning size-4" />
          <h3 className="font-semibold">Account Status</h3>
        </div>
        <p className="text-secondary text-xs leading-relaxed">
          Suspending immediately blocks login and session access while
          preserving all client, lead, and financial history.
        </p>
        <form ref={statusFormRef} action={statusAction} className="space-y-3">
          <input type="hidden" name="partnerId" value={partnerId} />
          <div className="space-y-1">
            <Label htmlFor="partner-status-select">Status</Label>
            <Select
              id="partner-status-select"
              name="status"
              value={selectedStatus}
              onChange={(e) =>
                setSelectedStatus(e.target.value as AccountStatus)
              }
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="INACTIVE">INACTIVE</option>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="partner-status-reason">Audit Reason</Label>
            <Input
              id="partner-status-reason"
              name="reason"
              required
              minLength={3}
              maxLength={300}
              placeholder="Reason for audit log"
            />
          </div>
          {statusState?.error && (
            <p className="text-danger text-xs">{statusState.error}</p>
          )}
          {statusState?.success && (
            <p className="text-success text-xs">{statusState.success}</p>
          )}
          <Button
            type="button"
            variant={selectedStatus === "ACTIVE" ? "primary" : "danger"}
            disabled={statusPending}
            className="w-full"
            onClick={() => {
              if (
                selectedStatus === "SUSPENDED" ||
                selectedStatus === "INACTIVE"
              ) {
                setConfirmOpen(true);
              } else {
                statusFormRef.current?.requestSubmit();
              }
            }}
          >
            {statusPending ? "Updating..." : "Update Account Status"}
          </Button>
        </form>

        <ConfirmationDialog
          open={confirmOpen}
          title={`${selectedStatus === "SUSPENDED" ? "Suspend" : "Deactivate"} partner account?`}
          description={`Confirm setting ${partnerName} to ${selectedStatus}. Existing financial, client, and lead audit records remain preserved.`}
          confirmLabel="Confirm Status Change"
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            statusFormRef.current?.requestSubmit();
          }}
        />
      </Card>

      {/* Assign Optional Target */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Target className="text-primary size-4" />
          <h3 className="font-semibold">Assign Optional Target</h3>
        </div>
        <form action={targetAction} className="space-y-3">
          <input type="hidden" name="partnerId" value={partnerId} />
          <div className="space-y-1">
            <Label htmlFor="target-type">Metric</Label>
            <Select
              id="target-type"
              name="targetType"
              defaultValue="CLIENT_CONVERSIONS"
            >
              <option value="CLIENT_CONVERSIONS">Verified Clients</option>
              <option value="REVENUE">Collected Revenue (INR)</option>
              <option value="LEADS">New Leads</option>
              <option value="DEMOS">Completed Demos</option>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="target-value">Target Value</Label>
            <Input
              id="target-value"
              name="targetValue"
              type="number"
              step="0.01"
              min="1"
              placeholder="e.g. 5"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="target-start">Period Start</Label>
              <Input
                id="target-start"
                name="periodStart"
                type="date"
                defaultValue={todayStr}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="target-end">Period End</Label>
              <Input
                id="target-end"
                name="periodEnd"
                type="date"
                defaultValue={monthEnd}
                required
              />
            </div>
          </div>
          {targetState?.error && (
            <p className="text-danger text-xs">{targetState.error}</p>
          )}
          {targetState?.success && (
            <p className="text-success text-xs">{targetState.success}</p>
          )}
          <Button type="submit" disabled={targetPending} className="w-full">
            {targetPending ? "Assigning..." : "Assign Target"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
