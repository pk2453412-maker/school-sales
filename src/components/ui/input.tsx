import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "border-border bg-card text-foreground placeholder:text-secondary focus-visible:ring-primary flex h-11 w-full rounded-lg border px-3.5 text-base focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60 sm:text-sm",
        className,
      )}
      {...props}
    />
  );
}
