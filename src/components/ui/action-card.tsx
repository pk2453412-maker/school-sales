import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";

export function ActionCard({
  title,
  description,
  icon: Icon,
  href,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
    >
      <Card className="group-hover:bg-muted/70 flex h-full items-start gap-4 p-4 transition-colors sm:p-5">
        <span className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="text-secondary mt-1 block text-sm leading-5">
            {description}
          </span>
        </span>
        <ArrowRight
          aria-hidden="true"
          className="text-secondary mt-1 size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </Card>
    </Link>
  );
}
