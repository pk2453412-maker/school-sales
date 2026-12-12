import type { ReactNode } from "react";

export function Dropdown({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="group relative">
      <summary className="border-border bg-card focus-visible:ring-primary flex min-h-10 cursor-pointer list-none items-center rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none">
        {label}
      </summary>
      <div className="border-border bg-card absolute right-0 z-20 mt-2 min-w-48 rounded-lg border p-1 shadow-lg">
        {children}
      </div>
    </details>
  );
}
