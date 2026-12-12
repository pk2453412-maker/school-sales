"use client";

import Link from "next/link";
import { CircleHelp, LogOut, Moon, Sun, UserRound } from "lucide-react";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { useRef, useSyncExternalStore } from "react";
import { AvatarInitials } from "@/components/shared/avatar-initials";
import { Button } from "@/components/ui/button";
import { clearServiceWorkerCaches } from "@/components/pwa/pwa-provider";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function AccountDropdown({
  name,
  email,
  profileHref,
  supportHref,
}: {
  name: string;
  email: string;
  profileHref: string;
  supportHref?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const effectiveTheme = mounted ? resolvedTheme : undefined;
  const Icon = effectiveTheme === "dark" ? Sun : Moon;
  const resolvedSupportHref =
    supportHref ??
    (profileHref.startsWith("/admin")
      ? "/admin/support"
      : "/partner/profile/support");

  function closeMenu() {
    if (ref.current) ref.current.open = false;
  }

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`Account menu for ${name}`}
        className="focus-visible:ring-primary flex size-11 cursor-pointer list-none items-center justify-center rounded-full outline-none focus-visible:ring-2"
      >
        <AvatarInitials name={name} />
      </summary>
      <div className="border-border bg-card absolute top-12 right-0 z-50 w-[min(288px,calc(100vw-2rem))] rounded-xl border p-2 shadow-lg">
        <div className="flex items-center gap-3 px-3 py-3">
          <AvatarInitials name={name} className="size-10" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="text-secondary truncate text-xs">{email}</p>
          </div>
        </div>
        <div className="border-border border-t pt-2">
          <Link
            href={profileHref}
            onClick={closeMenu}
            className="text-secondary hover:bg-muted hover:text-foreground flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm"
          >
            <UserRound aria-hidden="true" className="size-4" />
            My Profile
          </Link>
          <Button
            type="button"
            variant="ghost"
            className="text-secondary hover:text-foreground w-full justify-start px-3"
            onClick={() =>
              setTheme(effectiveTheme === "dark" ? "light" : "dark")
            }
          >
            <Icon aria-hidden="true" className="size-4" />
            Appearance
            <span className="text-secondary ml-auto text-xs capitalize">
              {effectiveTheme ?? "system"}
            </span>
          </Button>
          <Link
            href={resolvedSupportHref}
            onClick={closeMenu}
            className="text-secondary hover:bg-muted hover:text-foreground flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm"
          >
            <CircleHelp aria-hidden="true" className="size-4" />
            <span>Help & support</span>
          </Link>
          <div className="border-border border-t pt-2">
            <Button
              type="button"
              variant="ghost"
              className="w-full justify-start px-3 text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950"
              onClick={() => {
                clearServiceWorkerCaches();
                signOut({ callbackUrl: "/login" });
              }}
            >
              <LogOut aria-hidden="true" className="size-4" />
              Sign out
            </Button>
          </div>
        </div>
      </div>
    </details>
  );
}
