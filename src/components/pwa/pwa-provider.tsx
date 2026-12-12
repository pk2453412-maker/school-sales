"use client";

import { useEffect } from "react";
import { toast } from "sonner";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __arclivoDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function clearServiceWorkerCaches() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.controller?.postMessage({ type: "CLEAR_APP_CACHE" });
  if ("caches" in window) {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => undefined);
  }
}

export function PwaProvider() {
  useEffect(() => {
    function handleBeforeInstall(event: Event) {
      event.preventDefault();
      window.__arclivoDeferredInstallPrompt = event as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event("arclivo:pwa-install-available"));
    }

    function handleInstalled() {
      window.__arclivoDeferredInstallPrompt = null;
      window.dispatchEvent(new Event("arclivo:pwa-installed"));
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((registration) => {
          registration.addEventListener("updatefound", () => {
            const nextWorker = registration.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener("statechange", () => {
              if (
                nextWorker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                toast("A newer version of ArclivoLabs Sales is ready.", {
                  action: {
                    label: "Refresh",
                    onClick: () => {
                      nextWorker.postMessage({ type: "SKIP_WAITING" });
                      window.location.reload();
                    },
                  },
                });
              }
            });
          });
        })
        .catch(() => {
          // Service worker registration fails gracefully in unsupported or private browsing modes.
        });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  return null;
}
