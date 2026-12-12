import type { ReactNode } from "react";
import { requireUser } from "@/lib/permissions";
import { AppShell } from "@/components/layouts/app-shell";

export default async function PartnerLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser("SALES_PARTNER");
  return (
    <AppShell
      panel="partner"
      user={{ fullName: user.fullName, email: user.email }}
    >
      {children}
    </AppShell>
  );
}
