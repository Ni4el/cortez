import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { LandingBackButton } from "@/components/landing-back-button";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { sectionVisibility } from "@/lib/site-sections";

type LocalePageProps = { params: Promise<{ locale: string }> };

export const generateMetadata = async ({ params }: LocalePageProps) => {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "certification", { path: "/certyfikacja" });
};

export default async function CertificationPage({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!sectionVisibility.certification) notFound();
  const { messages: m } = await getRequestPreferences(locale);
  return <EmptyState eyebrow={m.certification} title={m.certificationTitle} backButton={<LandingBackButton defaultHash="#certyfikacja" />}><p>{m.certificationText}</p></EmptyState>;
}
