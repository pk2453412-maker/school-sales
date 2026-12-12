import Link from "next/link";
import { GraduationCap } from "lucide-react";

export function AppLogo({
  href,
  compact = false,
}: {
  href: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="ArclivoLabs Sales home"
      className="focus-visible:ring-primary inline-flex min-w-0 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:outline-none"
    >
      <span className="bg-primary flex size-10 shrink-0 items-center justify-center rounded-xl text-white">
        <GraduationCap aria-hidden="true" className="size-5" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="text-foreground block truncate text-sm font-semibold tracking-tight">
            ArclivoLabs
          </span>
          <span className="text-secondary block truncate text-[11px]">
            Sales Partner Portal
          </span>
        </span>
      )}
    </Link>
  );
}
