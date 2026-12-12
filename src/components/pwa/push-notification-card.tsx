"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushNotificationCard() {
  const [supported, setSupported] = useState(false);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(
    null,
  );
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const canPush =
      typeof window !== "undefined" &&
      "Notification" in window &&
      "serviceWorker" in navigator &&
      "PushManager" in window;
    setSupported(canPush);

    fetch("/api/notifications/push")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setServerConfigured(Boolean(data.configured));
        setPublicKey(data.publicKey ?? null);
      })
      .catch(() => setServerConfigured(false));

    if (canPush) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setSubscribed(Boolean(sub)))
        .catch(() => undefined);
    }
  }, []);

  async function enablePush() {
    if (!supported || !publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage(
          "Notification permission was denied in your browser. In-app notifications remain active.",
        );
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const subscription =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));
      const json = subscription.toJSON();
      const res = await fetch("/api/notifications/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          deviceLabel: navigator.userAgent.slice(0, 100),
        }),
      });
      if (!res.ok) {
        setMessage("Unable to register push notifications with the server.");
        return;
      }
      setSubscribed(true);
      setMessage("Browser push notifications enabled for this device.");
    } catch {
      setMessage("Unable to enable push notifications in this browser.");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    if (!supported) return;
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/notifications/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setSubscribed(false);
      setMessage("Push notifications disabled on this device.");
    } catch {
      setMessage("Unable to disable push notifications.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="bg-muted text-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
          <Bell className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-semibold">Device push notifications</h3>
          <p className="text-secondary mt-1 text-xs leading-5">
            Receive reminders for follow-ups, demos, commissions, and payouts.
            Lock-screen alerts omit sensitive financial amounts.
          </p>
        </div>
      </div>

      {!supported ? (
        <p className="text-secondary text-xs">
          Web Push is not supported in this browser. In-app notifications work
          as your fallback.
        </p>
      ) : serverConfigured === false ? (
        <p className="text-secondary text-xs">
          Server Web Push VAPID credentials are not configured. Contact your
          administrator to enable push alerts; in-app notifications remain
          active.
        </p>
      ) : subscribed ? (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={disablePush}
        >
          <BellOff className="size-4" aria-hidden="true" />
          {busy ? "Updating..." : "Unsubscribe on this device"}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={busy || !publicKey}
          onClick={enablePush}
        >
          <Bell className="size-4" aria-hidden="true" />
          {busy ? "Enabling..." : "Enable push notifications"}
        </Button>
      )}

      {message && (
        <p role="status" className="text-secondary text-xs">
          {message}
        </p>
      )}
    </Card>
  );
}
