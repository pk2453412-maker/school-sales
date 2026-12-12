"use client";

import Link from "next/link";
import { LifeBuoy, Menu } from "lucide-react";
import { useState } from "react";
import { AppLogo } from "@/components/shared/app-logo";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { NavigationLink } from "@/components/layouts/navigation-link";
import { adminNavigation } from "@/config/navigation";

export function AdminMobileDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="size-11 min-h-11 px-0 lg:hidden"
        aria-label="Open admin navigation"
        onClick={() => setOpen(true)}
      >
        <Menu aria-hidden="true" className="size-5" />
      </Button>
      <Sheet
        open={open}
        title="Admin navigation"
        onClose={() => setOpen(false)}
      >
        <div className="flex h-full flex-col">
          <AppLogo href="/admin/dashboard" />
          <p className="text-secondary mt-8 mb-3 px-3 text-xs font-semibold tracking-wide uppercase">
            Administration
          </p>
          <nav className="space-y-1" aria-label="Admin navigation">
            {adminNavigation.map((item) => (
              <NavigationLink
                key={item.href}
                item={item}
                onNavigate={() => setOpen(false)}
              />
            ))}
          </nav>
          <Link
            href="/admin/support"
            onClick={() => setOpen(false)}
            className="text-secondary border-border hover:bg-muted hover:text-foreground mt-auto flex min-h-11 items-center gap-3 border-t pt-4 text-sm font-medium"
          >
            <LifeBuoy aria-hidden="true" className="size-4" />
            <span>Help & support tickets</span>
          </Link>
        </div>
      </Sheet>
    </>
  );
}
