import Link from "next/link";
import { WifiOff } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function OfflinePage() {
  return (
    <main className="bg-background flex min-h-dvh items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md space-y-4 p-6 text-center sm:p-8">
        <div className="bg-muted text-secondary mx-auto flex size-12 items-center justify-center rounded-full">
          <WifiOff className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold">You appear to be offline</h1>
        <p className="text-secondary text-sm leading-6">
          ArclivoLabs Sales requires an active internet connection before
          viewing live school records, commission balances, or submitting
          financial requests.
        </p>
        <p className="text-secondary text-xs leading-5">
          For data security, private leads, bank details, and financial records
          are not cached offline.
        </p>
        <div className="pt-2">
          <Link
            href="/partner/dashboard"
            className="bg-primary inline-flex min-h-11 items-center justify-center rounded-lg px-5 text-sm font-medium text-white"
          >
            Try reconnecting
          </Link>
        </div>
      </Card>
    </main>
  );
}
