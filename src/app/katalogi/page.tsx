import type { Metadata } from "next";
import { DimensionCatalogs } from "@/components/dimension-catalogs";
import { getPublicArtworks, getPublicCatalogTags } from "@/lib/catalog.server";
import { buildDimensionCatalogs, normalizeTagName, type DimensionCatalogView } from "@/lib/dimension-catalogs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Katalogi dzieł",
  robots: { index: false, follow: false },
};

type KatalogiPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function KatalogiPage({ searchParams }: KatalogiPageProps) {
  const [artworks, catalogTags] = await Promise.all([getPublicArtworks(), getPublicCatalogTags()]);
  const catalogs = buildDimensionCatalogs(artworks, catalogTags);
  const params = await searchParams;
  const requestedCatalog = params?.katalog;
  const activeSlug = typeof requestedCatalog === "string"
    ? catalogs.find((catalog) => {
        const requested = normalizeTagName(requestedCatalog);
        return catalog.slug === requestedCatalog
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
