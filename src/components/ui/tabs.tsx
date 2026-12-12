import Link from "next/link";
import type { ReactNode } from "react";

export type TabItem = {
  label: string;
  href: string;
  current?: boolean;
};

export function Tabs({ items }: { items: TabItem[] }) {
  return (
    <nav
      aria-label="Page sections"
      className="border-border flex w-full max-w-full min-w-0 gap-4 overflow-x-auto border-b [scrollbar-width:none] [-ms-overflow-style:none] sm:gap-5 [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          className={`focus-visible:ring-primary min-h-11 shrink-0 whitespace-nowrap border-b-2 px-1 pt-2 text-sm focus-visible:ring-2 focus-visible:outline-none ${
            item.current
              ? "border-primary text-primary font-medium"
              : "text-secondary hover:text-foreground border-transparent"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function TabPanel({ children }: { children: ReactNode }) {
  return (
    <div role="tabpanel" className="pt-5">
      {children}
    </div>
  );
}
