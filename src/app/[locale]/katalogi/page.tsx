import type { Metadata } from "next";
import { cache } from "react";
import { DimensionCatalogs } from "@/components/dimension-catalogs";
import { getPublicArtworks, getPublicCatalogTags } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { buildDimensionCatalogs, normalizeTagName, type DimensionCatalogView } from "@/lib/dimension-catalogs";

export const dynamic = "force-dynamic";

type KatalogiPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type KatalogiCatalog = ReturnType<typeof buildDimensionCatalogs>[number];

function findRequestedCatalog(catalogs: KatalogiCatalog[], requestedCatalog: string | undefined) {
  if (typeof requestedCatalog !== "string") return undefined;
  const requested = normalizeTagName(requestedCatalog);
  return catalogs.find((catalog) => (
    catalog.slug === requestedCatalog
    || catalog.catalogId === requestedCatalog
    || catalog.tagId === requestedCatalog
    || normalizeTagName(catalog.title) === requested
    || normalizeTagName(catalog.tagName) === requested
  ));
}

const loadKatalogiCatalogs = cache(async () => {
  const [{ messages, language }, artworks] = await Promise.all([
    getRequestPreferences(),
    getPublicArtworks(),
  ]);
  const catalogTags = await getPublicCatalogTags(language.code);
  return {
    language,
    catalogs: buildDimensionCatalogs(artworks, catalogTags, messages.catalog),
  };
});

export async function generateMetadata({ searchParams }: KatalogiPageProps): Promise<Metadata> {
  const { catalogs } = await loadKatalogiCatalogs();
  const params = await searchParams;
  const activeCatalog = findRequestedCatalog(catalogs, typeof params?.katalog === "string" ? params.katalog : undefined);
  if (activeCatalog) {
    return getLocalizedMetadata("catalog", {
      path: `/katalogi?katalog=${encodeURIComponent(activeCatalog.slug)}`,
      variables: { name: activeCatalog.title },
      image: activeCatalog.items[0]?.thumbnail.src,
      keywords: [activeCatalog.title, activeCatalog.tagName],
    });
  }
  return getLocalizedMetadata("catalogs", { path: "/katalogi" });
}

export default async function KatalogiPage({ searchParams }: KatalogiPageProps) {
  const { catalogs } = await loadKatalogiCatalogs();
  const params = await searchParams;
  const activeCatalog = findRequestedCatalog(catalogs, typeof params?.katalog === "string" ? params.katalog : undefined);
  const activeSlug = activeCatalog?.slug ?? null;
  const initialView: DimensionCatalogView = params?.widok === "wall" ? "wall" : "compact";

  return (
    <section className="content-section dziela-v2-page" aria-labelledby="dziela-v2-title">
      <DimensionCatalogs key={activeSlug ?? "picker"} catalogs={catalogs} activeSlug={activeSlug} initialView={initialView} />
    </section>
  );
}
