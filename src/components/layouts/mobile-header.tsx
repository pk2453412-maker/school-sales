"use client";

import { AppLogo } from "@/components/shared/app-logo";
import { AccountDropdown } from "@/components/layouts/account-dropdown";
import { AdminMobileDrawer } from "@/components/layouts/admin-mobile-drawer";
import { NotificationCenter } from "@/components/layouts/notification-center";
import { ThemeToggle } from "@/components/shared/theme-toggle";

type Props = {
  panel: "partner" | "admin";
  user: { fullName: string; email: string };
};

export function MobileHeader({ panel, user }: Props) {
  const homeHref =
    panel === "admin" ? "/admin/dashboard" : "/partner/dashboard";
  return (
    <header className="border-border bg-card sticky top-0 z-20 border-b lg:hidden">
      <div className="flex min-h-16 min-w-0 items-center gap-1.5 px-2.5 sm:gap-2 sm:px-5">
        {panel === "admin" && <AdminMobileDrawer />}
        <AppLogo href={homeHref} compact />
        <div className="ml-0.5 min-w-0 flex-1">
          <p className="truncate text-xs font-semibold sm:text-sm">
            ArclivoLabs Sales
          </p>
          <p className="text-secondary hidden truncate text-[11px] min-[360px]:block">
            {panel === "admin" ? "Administration" : "Sales partner"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <NotificationCenter />
          {panel === "admin" && (
            <span className="hidden min-[360px]:inline-flex">
              <ThemeToggle />
            </span>
          )}
          <AccountDropdown
            name={user.fullName}
            email={user.email}
            profileHref={
              panel === "admin" ? "/admin/settings" : "/partner/profile"
            }
          />
        </div>
      </div>
    </header>
  );
}
