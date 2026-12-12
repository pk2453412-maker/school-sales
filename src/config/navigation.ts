import {
  BookOpen,
  CircleDollarSign,
  House,
  LayoutDashboard,
  LifeBuoy,
  Settings,
  Users,
  UserRound,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type AppNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export const partnerNavigation: AppNavItem[] = [
  { label: "Home", href: "/partner/dashboard", icon: House },
  { label: "Leads", href: "/partner/leads", icon: Users },
  { label: "Resources", href: "/partner/resources", icon: BookOpen },
  { label: "Earnings", href: "/partner/earnings", icon: Wallet },
  { label: "Profile", href: "/partner/profile", icon: UserRound },
];

export const adminNavigation: AppNavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Sales Partners", href: "/admin/partners", icon: Users },
  { label: "All Leads", href: "/admin/leads", icon: House },
  { label: "Clients", href: "/admin/clients", icon: UserRound },
  { label: "Payments", href: "/admin/payments", icon: CircleDollarSign },
  { label: "Resources", href: "/admin/resources", icon: BookOpen },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export const supportNavigation = {
  label: "Help & support",
  icon: LifeBuoy,
} satisfies Pick<AppNavItem, "label" | "icon">;

export function getPageTitle(pathname: string, navigation: AppNavItem[]) {
  return (
    navigation.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )?.label ?? "Workspace"
  );
}
