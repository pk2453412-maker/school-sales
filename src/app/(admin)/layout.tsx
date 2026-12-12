import type { ReactNode } from "react";
import { requireUser } from "@/lib/permissions";
import { AppShell } from "@/components/layouts/app-shell";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser("ADMIN");
  return (
    <AppShell
      panel="admin"
      user={{ fullName: user.fullName, email: user.email }}
    >
      {children}
    </AppShell>
  );
}
