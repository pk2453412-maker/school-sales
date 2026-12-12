"use client";

import { NavigationLink } from "@/components/layouts/navigation-link";
import type { AppNavItem } from "@/config/navigation";

export function MobileBottomNavigation({
  navigation,
}: {
  navigation: AppNavItem[];
}) {
  return (
    <nav
      aria-label="Partner navigation"
      className="border-border bg-card/95 fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5 px-1 pt-1 pb-[calc(0.375rem+env(safe-area-inset-bottom))]">
        {navigation.map((item) => (
          <li key={item.href}>
            <NavigationLink
              item={item}
              className="min-h-[52px] flex-col justify-center gap-1 rounded-lg px-1 py-1 text-[10px]"
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
