"use client";

import Link from "next/link";
import { ChevronsLeft, ChevronsRight, LifeBuoy } from "lucide-react";
import { useSyncExternalStore } from "react";
import { AppLogo } from "@/components/shared/app-logo";
import { AvatarInitials } from "@/components/shared/avatar-initials";
import { Button } from "@/components/ui/button";
import { NavigationLink } from "@/components/layouts/navigation-link";
import type { AppNavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "arclivo.sidebar.collapsed";
const CHANGE_EVENT = "arclivo:sidebar-preference";
let memoryPreference = false;

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function getSnapshot() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    memoryPreference = stored === "true";
    return memoryPreference;
  } catch {
    return memoryPreference;
  }
}

const getServerSnapshot = () => false;

export function setSidebarCollapsed(collapsed: boolean) {
  memoryPreference = collapsed;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(collapsed));
  } catch {
    // Keep the current preference in memory when storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useSidebarCollapsed() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function DesktopSidebar({
  navigation,
  panel,
  user,
}: {
  navigation: AppNavItem[];
  panel: "Sales Partner" | "Administration";
  user: { fullName: string; email: string };
}) {
  const collapsed = useSidebarCollapsed();
  const ToggleIcon = collapsed ? ChevronsRight : ChevronsLeft;

  return (
    <aside
      className={cn(
        "border-border bg-card fixed inset-y-0 left-0 z-30 hidden flex-col border-r transition-[width] duration-200 motion-reduce:transition-none lg:flex",
        collapsed ? "w-[72px]" : "w-60",
      )}
      aria-label={`${panel} navigation`}
    >
      <div
        className={cn(
          "border-border flex h-16 items-center border-b px-4",
          collapsed && "justify-center px-2",
        )}
      >
        <AppLogo
          href={
            panel === "Administration"
              ? "/admin/dashboard"
              : "/partner/dashboard"
          }
          compact={collapsed}
        />
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        {!collapsed && (
          <p className="text-secondary mb-3 px-3 text-[11px] font-semibold tracking-wide uppercase">
            {panel}
          </p>
        )}
        <nav className="space-y-1" aria-label="Main navigation">
          {navigation.map((item) => (
            <NavigationLink key={item.href} item={item} collapsed={collapsed} />
          ))}
        </nav>

        <div className="border-border mt-8 border-t pt-5">
          {!collapsed && (
            <p className="text-secondary mb-2 px-3 text-[11px] font-semibold tracking-wide uppercase">
              Support
            </p>
          )}
          <Link
            href={
              panel === "Administration"
                ? "/admin/support"
                : "/partner/profile/support"
            }
            title={collapsed ? "Help & support" : undefined}
            className={cn(
              "text-secondary hover:bg-muted hover:text-foreground focus-visible:ring-primary flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none",
              collapsed && "justify-center px-0",
            )}
          >
            <LifeBuoy aria-hidden="true" className="size-[18px] shrink-0" />
            {!collapsed && <span>Help & support</span>}
          </Link>
        </div>
      </div>

      <div className="border-border border-t p-3">
        <Link
          href={
            panel === "Administration" ? "/admin/settings" : "/partner/profile"
          }
          title={collapsed ? `${user.fullName}, ${user.email}` : undefined}
          className={cn(
            "hover:bg-muted flex min-h-12 items-center gap-3 rounded-lg px-2",
            collapsed && "justify-center px-0",
          )}
        >
          <AvatarInitials name={user.fullName} />
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {user.fullName}
              </span>
              <span className="text-secondary block truncate text-xs">
                {user.email}
              </span>
            </span>
          )}
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn(
            "text-secondary mt-2 w-full justify-start",
            collapsed && "justify-center px-0",
          )}
          onClick={() => setSidebarCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ToggleIcon aria-hidden="true" className="size-4" />
          {!collapsed && <span>{collapsed ? "Expand" : "Collapse"}</span>}
        </Button>
      </div>
    </aside>
  );
}
