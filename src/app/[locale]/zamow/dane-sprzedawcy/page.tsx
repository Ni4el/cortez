import { notFound } from "next/navigation";
import { LegalDocumentPage } from "@/components/legal-document-page";
import { getRequestPreferences } from "@/lib/i18n.server";
import { getLegalDocument, getLegalUi } from "@/lib/legal";
import { hasSellerDetails } from "@/lib/order-config";
import { sectionVisibility } from "@/lib/site-sections";

type LegalPageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: LegalPageProps) {
  const { locale } = await params;
  return { title: getLegalUi(locale).sellerTitle, robots: { index: false, follow: false } };
}

export default async function SellerPage({ params }: LegalPageProps) {
  const { locale } = await params;
  if (!sectionVisibility.order) notFound();
  const { language, messages } = await getRequestPreferences(locale);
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
