import { notFound } from "next/navigation";
import { LegalDocumentPage } from "@/components/legal-document-page";
import { getRequestPreferences } from "@/lib/i18n.server";
import { getLegalDocument, getLegalUi } from "@/lib/legal";
import { sectionVisibility } from "@/lib/site-sections";

export async function generateMetadata() {
  const { language } = await getRequestPreferences();
  return { title: getLegalUi(language.code).privacyTitle, robots: { index: false, follow: false } };
}

export default async function PrivacyPage() {
  if (!sectionVisibility.order) notFound();
  const { language, messages } = await getRequestPreferences();
  const ui = getLegalUi(language.code);

  return (
    <LegalDocumentPage
      document={getLegalDocument("privacy", language.code)}
      ui={ui}
      eyebrow={messages.orders}
      locale={language.code}
    />
  );
}
