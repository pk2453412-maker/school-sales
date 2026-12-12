import { getInitials } from "@/components/shared/avatar-initials";

export function Avatar({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-label={name}
      className={`bg-muted text-foreground inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
