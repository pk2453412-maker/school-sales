"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import type { AppNavItem } from "@/config/navigation";
import { getPageTitle } from "@/config/navigation";

export function BreadcrumbNavigation({
  navigation,
  panel,
}: {
  navigation: AppNavItem[];
  panel: "partner" | "admin";
}) {
  const pathname = usePathname();
  const homeHref =
    panel === "partner" ? "/partner/dashboard" : "/admin/dashboard";
  const title = getPageTitle(pathname, navigation);
  if (pathname === homeHref) {
    return (
      <p className="text-secondary text-xs">
        {panel === "partner" ? "Workspace" : "Administration"}
      </p>
    );
  }
  return (
    <nav
      aria-label="Breadcrumb"
      className="text-secondary flex items-center gap-1.5 text-xs"
    >
      <Link href={homeHref} className="hover:text-foreground">
        Home
      </Link>
      <ChevronRight aria-hidden="true" className="size-3" />
      <span aria-current="page" className="text-foreground">
        {title}
      </span>
    </nav>
  );
}
