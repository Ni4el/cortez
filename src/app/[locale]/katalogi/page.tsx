import type { Metadata } from "next";
import { DimensionCatalogs } from "@/components/dimension-catalogs";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbList } from "@/lib/breadcrumbs";
import { getLocalizedMetadata } from "@/lib/i18n.server";
import { loadKatalogiCatalogs } from "@/lib/katalogi.server";

type KatalogiPageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: KatalogiPageProps): Promise<Metadata> {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "catalogs", { path: "/katalogi" });
}

export default async function KatalogiPage({ params }: KatalogiPageProps) {
  const { locale } = await params;
  const { messages, language, catalogs } = await loadKatalogiCatalogs(locale);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbList([
        { name: messages.home, path: "/" },
        { name: messages.catalogsEyebrow, path: "/katalogi" },
      ], language.code),
    ],
  };

  return (
    <section className="content-section dziela-v2-page" aria-labelledby="dziela-v2-title">
      <JsonLd data={structuredData} />
      <DimensionCatalogs catalogs={catalogs} />
    </section>
  );
}
