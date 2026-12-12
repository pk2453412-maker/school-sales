import { LoadingSpinner } from "@/components/ui/loading-spinner";

export default function Loading() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center"
    >
      <LoadingSpinner label="Loading page" />
    </main>
  );
}
