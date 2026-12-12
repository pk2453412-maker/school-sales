import { GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SchoolRegistrationForm } from "@/features/registrations/components/school-registration-form";
import { getPublicRegistrationContext } from "@/features/registrations/registration.service";

export default async function SchoolRegistrationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const context = await getPublicRegistrationContext(token);
  if (!context) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <Card className="space-y-2 p-6">
          <h1 className="text-xl font-semibold">
            Registration link unavailable
          </h1>
          <p className="text-secondary text-sm leading-6">
            This link may have expired, been used, or been deactivated. Contact
            the sales partner who shared it with you.
          </p>
        </Card>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:py-12">
      <header className="flex items-center gap-2 font-semibold">
        <span className="bg-primary flex size-9 items-center justify-center rounded-lg text-white">
          <GraduationCap className="size-5" aria-hidden="true" />
        </span>
        ArclivoLabs School ERP
      </header>
      <SchoolRegistrationForm token={token} defaults={context} />
      <p className="text-secondary text-center text-xs">
        This request does not activate a school subscription or create ERP login
        credentials.
      </p>
    </main>
  );
}
