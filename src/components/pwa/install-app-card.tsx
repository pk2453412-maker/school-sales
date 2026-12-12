"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { BeforeInstallPromptEvent } from "./pwa-provider";

type PlatformHint = "ios" | "android" | "desktop";

function detectPlatform(): PlatformHint {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

function checkStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function InstallAppCard() {
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<PlatformHint>("desktop");
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setInstalled(checkStandalone());
    setPlatform(detectPlatform());
    if (window.__arclivoDeferredInstallPrompt) {
      setDeferredPrompt(window.__arclivoDeferredInstallPrompt);
    }

    const onPromptAvailable = () => {
      setDeferredPrompt(window.__arclivoDeferredInstallPrompt ?? null);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setStatusMessage("ArclivoLabs Sales is installed on your device.");
    };

    window.addEventListener("arclivo:pwa-install-available", onPromptAvailable);
    window.addEventListener("arclivo:pwa-installed", onInstalled);
    return () => {
      window.removeEventListener(
        "arclivo:pwa-install-available",
        onPromptAvailable,
      );
      window.removeEventListener("arclivo:pwa-installed", onInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    window.__arclivoDeferredInstallPrompt = null;
    setDeferredPrompt(null);
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setStatusMessage("Installation started.");
    } else {
      setStatusMessage(
        "Installation dismissed. You can install anytime from browser menu.",
      );
    }
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
          <Smartphone className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-semibold">Install ArclivoLabs Sales</h3>
          <p className="text-secondary mt-1 text-xs leading-5">
            Install the portal on your home screen for quick full-screen mobile
            access without an app store.
          </p>
        </div>
      </div>

      {installed ? (
        <div className="bg-success/10 text-success flex items-center gap-2 rounded-lg p-3 text-sm font-medium">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          App is running in installed standalone mode.
        </div>
      ) : deferredPrompt ? (
        <Button
          type="button"
          onClick={handleInstallClick}
          className="w-full sm:w-auto"
        >
          <Download className="size-4" aria-hidden="true" />
          Install App
        </Button>
      ) : platform === "ios" ? (
        <div className="bg-muted space-y-2 rounded-lg p-3 text-xs leading-5">
          <p className="flex items-center gap-1.5 font-medium">
            <Share className="size-3.5" aria-hidden="true" />
            iPhone / iPad (Safari) installation
          </p>
          <ol className="text-secondary list-decimal space-y-1 pl-4">
            <li>Open this page in Safari on iOS.</li>
            <li>Tap the Share icon at the bottom of Safari.</li>
            <li>Select &ldquo;Add to Home Screen&rdquo; and tap Add.</li>
          </ol>
        </div>
      ) : platform === "android" ? (
        <div className="bg-muted space-y-2 rounded-lg p-3 text-xs leading-5">
          <p className="font-medium">Android browser installation</p>
          <p className="text-secondary">
            In Chrome or Edge on Android, open the browser menu (⋮) and choose{" "}
            <strong className="text-foreground">Install app</strong> or{" "}
            <strong className="text-foreground">Add to Home screen</strong>.
            Direct install prompts depend on browser support and HTTPS.
          </p>
        </div>
      ) : (
        <div className="bg-muted space-y-1 rounded-lg p-3 text-xs leading-5">
          <p className="font-medium">Desktop installation</p>
          <p className="text-secondary">
            Supported Chromium-based browsers (Chrome, Edge) display an install
            icon in the address bar when served over HTTPS. Not all browsers
            support direct app installation.
          </p>
        </div>
      )}

      {statusMessage && (
        <p role="status" className="text-secondary text-xs">
          {statusMessage}
        </p>
      )}
    </Card>
  );
}
