"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppNavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

export function NavigationLink({
  item,
  collapsed = false,
  onNavigate,
  className,
}: {
  item: AppNavItem;
  collapsed?: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        "group focus-visible:ring-primary flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2",
        active
          ? "bg-primary/10 text-primary"
          : "text-secondary hover:bg-muted hover:text-foreground",
        collapsed && "justify-center px-0",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-[18px] shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}
