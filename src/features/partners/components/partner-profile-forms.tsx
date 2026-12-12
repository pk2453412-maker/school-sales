"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  updatePartnerProfileAction,
  uploadPartnerPhotoAction,
} from "@/features/partners/actions/partners";
import { changePasswordAction } from "@/features/auth/actions";
import { savePartnerPayoutAccountAction } from "@/features/payouts/actions/payouts";
import { saveNotificationPreferencesAction } from "@/features/notifications/actions";

const emptyState: { error?: string; success?: string } = {};

export function EditProfileForm({
  defaults,
}: {
  defaults: {
    fullName: string;
    phone: string;
    city: string;
    district: string;
    state: string;
    marketingOptIn: boolean;
  };
}) {
  const [state, action, pending] = useActionState(
    updatePartnerProfileAction,
    emptyState,
  );
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            name="fullName"
            defaultValue={defaults.fullName}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone number</Label>
          <Input id="phone" name="phone" defaultValue={defaults.phone} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="city">City</Label>
          <Input id="city" name="city" defaultValue={defaults.city} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="district">District</Label>
          <Input
            id="district"
            name="district"
            defaultValue={defaults.district}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="state">State</Label>
          <Input id="state" name="state" defaultValue={defaults.state} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="marketingOptIn"
          defaultChecked={defaults.marketingOptIn}
          className="size-4 rounded"
        />
        <span>
          Receive optional product updates and partner program tips via email
        </span>
      </label>
      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-success text-sm">
          {state.success}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save profile changes"}
      </Button>
    </form>
  );
}

export function UploadPhotoForm() {
  const [state, action, pending] = useActionState(
    uploadPartnerPhotoAction,
    emptyState,
  );
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="space-y-1 text-xs">
        <span className="text-secondary block">
          Upload profile photo (JPG, PNG, WEBP · max 2 MB)
        </span>
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          required
          className="text-sm"
        />
      </label>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Uploading..." : "Upload photo"}
      </Button>
      {state.error && <p className="text-danger text-xs">{state.error}</p>}
      {state.success && <p className="text-success text-xs">{state.success}</p>}
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<
    { error?: string; success?: string },
    FormData
  >((prev, fd) => changePasswordAction(prev, fd), emptyState);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="currentPassword">Current password</Label>
        <PasswordInput
          id="currentPassword"
          name="currentPassword"
          autoComplete="current-password"
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="newPassword">New password (min 12 characters)</Label>
          <PasswordInput
            id="newPassword"
            name="newPassword"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirmNewPassword">Confirm new password</Label>
          <PasswordInput
            id="confirmNewPassword"
            name="confirmPassword"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </div>
      </div>
      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Updating password..." : "Change password"}
      </Button>
    </form>
  );
}

export function PayoutAccountForm() {
  const [state, action, pending] = useActionState(
    savePartnerPayoutAccountAction,
    emptyState,
  );
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="accountHolderName">Account holder name</Label>
          <Input
            id="accountHolderName"
            name="accountHolderName"
            required
            placeholder="Name on bank account"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bankName">Bank name</Label>
          <Input
            id="bankName"
            name="bankName"
            required
            placeholder="e.g. State Bank of India"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="accountNumber">Bank account number</Label>
          <Input
            id="accountNumber"
            name="accountNumber"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            required
            placeholder="6–22 digits"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ifscCode">IFSC code</Label>
          <Input
            id="ifscCode"
            name="ifscCode"
            autoComplete="off"
            required
            placeholder="e.g. SBIN0001234"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="upiId">UPI ID (optional)</Label>
          <Input
            id="upiId"
            name="upiId"
            autoComplete="off"
            placeholder="e.g. partner@okaxis"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bankConfirmPassword">
            Confirm current password to save
          </Label>
          <PasswordInput
            id="bankConfirmPassword"
            name="currentPassword"
            autoComplete="current-password"
            required
          />
        </div>
      </div>
      <p className="text-secondary text-xs">
        Never enter OTPs, UPI PINs, or banking passwords. Account numbers and
        UPI IDs are encrypted at rest and verified by administration before
        payouts.
      </p>
      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-success text-sm">
          {state.success}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Encrypting & saving..." : "Save payout account"}
      </Button>
    </form>
  );
}

export function NotificationPreferencesForm({
  items,
}: {
  items: {
    key: string;
    label: string;
    inAppEnabled: boolean;
    emailEnabled: boolean;
    pushEnabled: boolean;
  }[];
}) {
  const [state, action, pending] = useActionState<
    { error?: string; success?: string },
    FormData
  >((prev, fd) => saveNotificationPreferencesAction(prev, fd), emptyState);
  return (
    <form action={action} className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-secondary border-b text-xs">
            <tr>
              <th className="py-2 pr-3 font-medium">Event</th>
              <th className="px-2 py-2 text-center font-medium">In-App</th>
              <th className="px-2 py-2 text-center font-medium">Email</th>
              <th className="px-2 py-2 text-center font-medium">Push</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((item) => (
              <tr key={item.key}>
                <td className="py-2 pr-3 text-xs sm:text-sm">{item.label}</td>
                <td className="px-2 py-2 text-center">
                  <input
                    type="checkbox"
                    aria-label={`${item.label} in-app`}
                    name={`inApp:${item.key}`}
                    defaultChecked={item.inAppEnabled}
                    className="size-4"
                  />
                </td>
                <td className="px-2 py-2 text-center">
                  <input
                    type="checkbox"
                    aria-label={`${item.label} email`}
                    name={`email:${item.key}`}
                    defaultChecked={item.emailEnabled}
                    className="size-4"
                  />
                </td>
                <td className="px-2 py-2 text-center">
                  <input
                    type="checkbox"
                    aria-label={`${item.label} push`}
                    name={`push:${item.key}`}
                    defaultChecked={item.pushEnabled}
                    className="size-4"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {state.success && (
        <p role="status" className="text-success text-sm">
          {state.success}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Saving preferences..." : "Save notification preferences"}
      </Button>
    </form>
  );
}
