import type { ReactNode } from "react";
import { Info } from "lucide-react";

export function InfoBanner({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div
      role="note"
      className="border-border bg-muted/60 flex gap-3 rounded-xl border p-4"
    >
      <Info
        aria-hidden="true"
        className="text-primary mt-0.5 size-4 shrink-0"
      />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <div className="text-secondary mt-1 text-sm leading-5">{children}</div>
      </div>
    </div>
  );
}
