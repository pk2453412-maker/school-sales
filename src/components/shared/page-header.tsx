import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  eyebrow,
  action,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex min-w-0 flex-col gap-4 sm:mb-8 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-6 sm:gap-y-3">
      <div className="min-w-0 w-full sm:w-auto sm:flex-1">
        {eyebrow && (
          <p className="text-secondary mb-1 text-xs font-medium">{eyebrow}</p>
        )}
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight break-words sm:text-[28px]">
          {title}
        </h1>
        <p className="text-secondary mt-2 max-w-2xl text-sm leading-6">
          {description}
        </p>
      </div>
      {action && (
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
          {action}
        </div>
      )}
    </header>
  );
}
