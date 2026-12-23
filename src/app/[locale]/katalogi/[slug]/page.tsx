import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { DimensionCatalogs } from "@/components/dimension-catalogs";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbList } from "@/lib/breadcrumbs";
import { findCatalogBySlug } from "@/lib/dimension-catalogs";
import { getLocalizedMetadata } from "@/lib/i18n.server";
import { loadCatalogAlternatePaths, loadKatalogiCatalogs } from "@/lib/katalogi.server";
import { localizedPath } from "@/lib/locale-routing";

type CatalogPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

export async function generateMetadata({ params }: CatalogPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const { messages, catalogs } = await loadKatalogiCatalogs(locale);
  const catalog = findCatalogBySlug(catalogs, slug);
  if (!catalog) {
    return { title: messages.catalog, robots: { index: false, follow: false } };
  }
  const alternatePaths = await loadCatalogAlternatePaths(catalog.catalogId);
  return getLocalizedMetadata(locale, "catalog", {
    path: `/katalogi/${catalog.slug}`,
    alternatePaths,
    variables: { name: catalog.title },
    image: catalog.items[0]?.thumbnail.src,
    keywords: [catalog.title, catalog.tagName],
  });
}

export default async function CatalogPage({ params }: CatalogPageProps) {
  const { locale, slug } = await params;
  const { messages, language, catalogs } = await loadKatalogiCatalogs(locale);
  const catalog = findCatalogBySlug(catalogs, slug);
  if (!catalog) notFound();
  if (slug !== catalog.slug) permanentRedirect(localizedPath(`/katalogi/${catalog.slug}`, language.code));

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbList([
        { name: messages.home, path: "/" },
        { name: messages.catalogsEyebrow, path: "/katalogi" },
        { name: catalog.title, path: `/katalogi/${catalog.slug}` },
      ], language.code),
    ],
  };

  return (
    <section className="content-section dziela-v2-page" aria-labelledby="dziela-v2-title">
      <JsonLd data={structuredData} />
      <DimensionCatalogs catalogs={catalogs} activeSlug={catalog.slug} />
    </section>
  );
}
