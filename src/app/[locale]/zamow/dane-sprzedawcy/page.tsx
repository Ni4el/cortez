import { notFound } from "next/navigation";
import { LegalDocumentPage } from "@/components/legal-document-page";
import { getRequestPreferences } from "@/lib/i18n.server";
import { getLegalDocument, getLegalUi } from "@/lib/legal";
import { hasSellerDetails } from "@/lib/order-config";
import { sectionVisibility } from "@/lib/site-sections";

export async function generateMetadata() {
  const { language } = await getRequestPreferences();
  return { title: getLegalUi(language.code).sellerTitle, robots: { index: false, follow: false } };
}

export default async function SellerPage() {
  if (!sectionVisibility.order) notFound();
  const { language, messages } = await getRequestPreferences();
  const ui = getLegalUi(language.code);

  return (
    <LegalDocumentPage
      document={getLegalDocument("seller", language.code)}
      ui={ui}
      eyebrow={messages.orders}
      locale={language.code}
      pending={!hasSellerDetails()}
    />
  );
}
