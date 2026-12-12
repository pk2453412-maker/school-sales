import Link from "next/link";

const links = [
  ["Clients", "/admin/clients"],
  ["Registrations", "/admin/clients/registrations"],
  ["Payment verification", "/admin/clients/verification"],
  ["Onboarding", "/admin/clients/onboarding"],
  ["Referral links", "/admin/clients/referrals"],
] as const;

export function ClientAdminNavigation() {
  return (
    <nav
      aria-label="Client administration"
      className="mb-6 flex flex-wrap gap-2"
    >
      {links.map(([label, href]) => (
        <Link
          key={href}
          href={href}
          className="border-border bg-card hover:bg-muted rounded-full border px-3 py-2 text-sm font-medium"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
