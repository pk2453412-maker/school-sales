"use client";

import type { ReactNode } from "react";
import { AppHeader } from "@/components/layouts/app-header";
import { DesktopSidebar } from "@/components/layouts/desktop-sidebar";
import { MobileBottomNavigation } from "@/components/layouts/mobile-bottom-navigation";
import { PageContainer } from "@/components/shared/page-container";
import { adminNavigation, partnerNavigation } from "@/config/navigation";
import { useSidebarCollapsed } from "@/components/layouts/desktop-sidebar";
import { cn } from "@/lib/utils";

export function AppShell({
  panel,
  user,
  children,
}: {
  panel: "partner" | "admin";
  user: { fullName: string; email: string };
  children: ReactNode;
}) {
  const collapsed = useSidebarCollapsed();
  const navigation = panel === "partner" ? partnerNavigation : adminNavigation;
  const panelLabel = panel === "partner" ? "Sales Partner" : "Administration";

  return (
    <div className="min-h-dvh overflow-x-clip">
      <DesktopSidebar navigation={navigation} panel={panelLabel} user={user} />
      <div
        className={cn(
          "min-h-dvh min-w-0 transition-[margin] duration-200 motion-reduce:transition-none",
          collapsed ? "lg:ml-[72px]" : "lg:ml-60",
        )}
      >
        <AppHeader panel={panel} user={user} />
        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 overflow-x-clip px-3 pt-6 pb-28 outline-none sm:px-6 sm:pt-8 lg:px-8 lg:pb-10"
        >
          <PageContainer>{children}</PageContainer>
        </main>
      </div>
      {panel === "partner" && (
        <MobileBottomNavigation navigation={partnerNavigation} />
      )}
    </div>
  );
}
