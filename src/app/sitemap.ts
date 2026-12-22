import type { MetadataRoute } from "next";
import { loadPublicArtworks, loadPublicCatalogTags } from "@/lib/catalog.server";
import { buildDimensionCatalogs } from "@/lib/dimension-catalogs";
import { defaultLocale, localizedPath, supportedLocales } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";
import { absoluteUrl } from "@/lib/site-url";
import { createPublicSupabaseClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

type SitemapEntryOptions = {
  lastModified?: Date;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
};

function localizedEntries(path: string, options: SitemapEntryOptions): MetadataRoute.Sitemap {
  const languages = {
    ...Object.fromEntries(supportedLocales.map((locale) => [locale, absoluteUrl(localizedPath(path, locale))])),
    "x-default": absoluteUrl(localizedPath(path, defaultLocale)),
  };
  return supportedLocales.map((locale) => ({
    url: absoluteUrl(localizedPath(path, locale)),
    alternates: { languages },
    ...options,
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    ...localizedEntries("/", { changeFrequency: "weekly", priority: 1 }),
    ...localizedEntries("/katalogi", { changeFrequency: "weekly", priority: 0.9 }),
    ...localizedEntries("/o-artyscie", { changeFrequency: "monthly", priority: 0.8 }),
  ];
  if (sectionVisibility.gallery) {
    entries.push(...localizedEntries("/galeria", { changeFrequency: "weekly", priority: 0.7 }));
  }
  if (sectionVisibility.order) {
    entries.push(...localizedEntries("/zamow", { changeFrequency: "monthly", priority: 0.8 }));
    entries.push(...localizedEntries("/obrazy-w-ramie", { changeFrequency: "monthly", priority: 0.6 }));
  }
  if (sectionVisibility.exhibitions) {
    entries.push(...localizedEntries("/wystawy", { changeFrequency: "weekly", priority: 0.7 }));
  }
  if (sectionVisibility.certification) {
    entries.push(...localizedEntries("/certyfikacja", { changeFrequency: "monthly", priority: 0.4 }));
  }

  try {
    const supabase = createPublicSupabaseClient();
    const [artworks, catalogTags, roomsResult, exhibitionsResult] = await Promise.all([
      loadPublicArtworks("pl", "PLN"),
      loadPublicCatalogTags("pl"),
      sectionVisibility.gallery
        ? supabase.from("rooms").select("slug,updated_at").eq("is_published", true).order("sort_order")
        : Promise.resolve({ data: [] as { slug: string; updated_at?: string | null }[], error: null }),
      sectionVisibility.exhibitions
        ? supabase.from("exhibitions").select("slug,updated_at").eq("is_published", true).order("sort_order")
        : Promise.resolve({ data: [] as { slug: string; updated_at?: string | null }[], error: null }),
    ]);

    for (const artwork of artworks) {
      entries.push(...localizedEntries(`/dziela/${artwork.slug}`, {
        lastModified: artwork.createdAt ? new Date(artwork.createdAt) : undefined,
        changeFrequency: "monthly",
        priority: 0.8,
      }));
    }

    const catalogs = buildDimensionCatalogs(artworks, catalogTags, "Katalog");
    for (const catalog of catalogs) {
      entries.push(...localizedEntries(`/katalogi?katalog=${encodeURIComponent(catalog.slug)}`, {
        changeFrequency: "weekly",
        priority: 0.7,
      }));
    }

    if (!roomsResult.error) {
      for (const room of (roomsResult.data ?? []) as { slug: string; updated_at?: string | null }[]) {
        entries.push(...localizedEntries(`/galeria/${room.slug}`, {
          lastModified: room.updated_at ? new Date(room.updated_at) : undefined,
          changeFrequency: "monthly",
          priority: 0.5,
        }));
      }
    }

    if (sectionVisibility.exhibitions && !exhibitionsResult.error) {
      for (const exhibition of (exhibitionsResult.data ?? []) as { slug: string; updated_at?: string | null }[]) {
        entries.push(...localizedEntries(`/wystawy/${exhibition.slug}`, {
          lastModified: exhibition.updated_at ? new Date(exhibition.updated_at) : undefined,
          changeFrequency: "monthly",
          priority: 0.6,
        }));
      }
    }
  } catch {
    // Keep the core pages available if Supabase is temporarily unreachable.
  }

  return entries;
}
