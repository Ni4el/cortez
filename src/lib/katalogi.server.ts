import { cache } from "react";
import { getPublicArtworks, getPublicCatalogTags } from "@/lib/catalog.server";
import { getRequestPreferences } from "@/lib/i18n.server";
import { buildDimensionCatalogs } from "@/lib/dimension-catalogs";
import { supportedLocales } from "@/lib/locale-routing";

export const loadKatalogiCatalogs = cache(async (locale: string) => {
  const [{ messages, language }, artworks] = await Promise.all([
    getRequestPreferences(locale),
    getPublicArtworks(locale),
  ]);
  const catalogTags = await getPublicCatalogTags(language.code);
  return {
    messages,
    language,
    catalogs: buildDimensionCatalogs(artworks, catalogTags, messages.catalog),
  };
});

export const loadCatalogAlternatePaths = cache(async (catalogId: string) => {
  const entries = await Promise.all(
    supportedLocales.map(async (locale): Promise<[string, string] | null> => {
      const catalogTags = await getPublicCatalogTags(locale);
      const catalog = buildDimensionCatalogs([], catalogTags).find((item) => item.catalogId === catalogId);
      return catalog ? [locale, `/katalogi/${catalog.slug}`] : null;
    }),
  );
  return Object.fromEntries(entries.filter((entry): entry is [string, string] => entry !== null));
});
