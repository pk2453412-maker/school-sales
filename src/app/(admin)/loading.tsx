import { PageSkeleton } from "@/components/shared/page-skeleton";

export default function AdminLoading() {
  return (
    <div className="px-4 pt-6 sm:px-6 lg:px-8">
      <PageSkeleton />
    </div>
  );
}
