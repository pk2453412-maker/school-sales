export type PublicCompanySettings = {
  companyName: string;
  companyEmail: string | null;
  companyPhone: string | null;
};

export const DEFAULT_PUBLIC_COMPANY_SETTINGS: PublicCompanySettings = {
  companyName: "ArclivoLabs",
  companyEmail: null,
  companyPhone: null,
};

export async function resolvePublicCompanySettings(
  load: () => Promise<PublicCompanySettings>,
): Promise<PublicCompanySettings> {
  try {
    return await load();
  } catch {
    return DEFAULT_PUBLIC_COMPANY_SETTINGS;
  }
}
