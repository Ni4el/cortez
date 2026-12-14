import type { Metadata } from "next";
import { DimensionCatalogs } from "@/components/dimension-catalogs";
import { getPublicArtworks, getPublicCatalogTags } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { buildDimensionCatalogs, normalizeTagName, type DimensionCatalogView } from "@/lib/dimension-catalogs";

export const dynamic = "force-dynamic";

export const generateMetadata = (): Promise<Metadata> => getLocalizedMetadata("catalogsTitle");

type KatalogiPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function KatalogiPage({ searchParams }: KatalogiPageProps) {
  const [{ messages, language }, artworks] = await Promise.all([
    getRequestPreferences(),
    getPublicArtworks(),
  ]);
  const catalogTags = await getPublicCatalogTags(language.code);
  const catalogs = buildDimensionCatalogs(artworks, catalogTags, messages.catalog);
  const params = await searchParams;
  const requestedCatalog = params?.katalog;
  const activeSlug = typeof requestedCatalog === "string"
    ? catalogs.find((catalog) => {
        const requested = normalizeTagName(requestedCatalog);
        return catalog.slug === requestedCatalog
          || catalog.catalogId === requestedCatalog
          || catalog.tagId === requestedCatalog
          || normalizeTagName(catalog.title) === requested
          || normalizeTagName(catalog.tagName) === requested;
      })?.slug ?? null
    : null;
  const initialView: DimensionCatalogView = params?.widok === "wall" ? "wall" : "compact";

  return (
    <section className="content-section dziela-v2-page" aria-labelledby="dziela-v2-title">
      <DimensionCatalogs key={activeSlug ?? "picker"} catalogs={catalogs} activeSlug={activeSlug} initialView={initialView} />
    </section>
  );
}
