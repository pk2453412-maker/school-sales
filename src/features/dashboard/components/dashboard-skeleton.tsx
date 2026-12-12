import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-6">
      <span className="sr-only">Loading dashboard</span>
      <div className="space-y-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
        <Card className="bg-primary space-y-5 p-5 sm:p-6">
          <Skeleton className="h-5 w-36 bg-white/20" />
          <Skeleton className="h-10 w-44 bg-white/20" />
          <Skeleton className="h-11 w-full bg-white/20" />
        </Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Card key={index} className="space-y-4 p-4">
              <Skeleton className="size-9" />
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-4 w-24 max-w-full" />
            </Card>
          ))}
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="h-48 p-5">
          <Skeleton className="h-5 w-36" />
          <div className="mt-5 grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        </Card>
        <Card className="h-48 p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-5 h-24 w-full" />
        </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="h-64 p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-5 h-40 w-full" />
        </Card>
        <Card className="h-64 p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-5 h-40 w-full" />
        </Card>
      </div>
    </div>
  );
}
