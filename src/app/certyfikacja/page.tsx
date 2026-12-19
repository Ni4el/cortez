import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { LandingBackButton } from "@/components/landing-back-button";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { sectionVisibility } from "@/lib/site-sections";

export const generateMetadata = () => getLocalizedMetadata("certification", { path: "/certyfikacja" });

export default async function CertificationPage() {
  if (!sectionVisibility.certification) notFound();
  const { messages: m } = await getRequestPreferences();
  return <EmptyState eyebrow={m.certification} title={m.certificationTitle} backButton={<LandingBackButton defaultHash="#certyfikacja" />}><p>{m.certificationText}</p></EmptyState>;
}
