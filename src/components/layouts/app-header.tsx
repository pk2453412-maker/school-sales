"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { AccountDropdown } from "@/components/layouts/account-dropdown";
import { BreadcrumbNavigation } from "@/components/layouts/breadcrumb-navigation";
import { MobileHeader } from "@/components/layouts/mobile-header";
import { NotificationCenter } from "@/components/layouts/notification-center";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  adminNavigation,
  getPageTitle,
  partnerNavigation,
} from "@/config/navigation";
import {
  setSidebarCollapsed,
  useSidebarCollapsed,
} from "@/components/layouts/desktop-sidebar";

export function AppHeader({
  panel,
  user,
}: {
  panel: "partner" | "admin";
  user: { fullName: string; email: string };
}) {
  const pathname = usePathname();
  const navigation = panel === "partner" ? partnerNavigation : adminNavigation;
  const profileHref =
    panel === "admin" ? "/admin/settings" : "/partner/profile";
  const pageTitle = getPageTitle(pathname, navigation);
  const collapsed = useSidebarCollapsed();

  return (
    <>
      <MobileHeader panel={panel} user={user} />
      <header className="border-border bg-card sticky top-0 z-20 hidden h-16 items-center justify-between border-b px-6 lg:flex">
        <div className="flex min-w-0 items-center gap-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="size-10 min-h-10 px-0"
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
            onClick={() => {
              setSidebarCollapsed(!collapsed);
            }}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-[18px]" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-[18px]" />
            )}
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold">{pageTitle}</h1>
            <BreadcrumbNavigation navigation={navigation} panel={panel} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <NotificationCenter />
          <div className="border-border mx-2 h-7 border-l" />
          <AccountDropdown
            name={user.fullName}
            email={user.email}
            profileHref={profileHref}
          />
        </div>
      </header>
    </>
  );
}
