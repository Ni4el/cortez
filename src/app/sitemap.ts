import type { MetadataRoute } from "next";
import { loadPublicArtworks, loadPublicCatalogTags } from "@/lib/catalog.server";
import { buildDimensionCatalogs } from "@/lib/dimension-catalogs";
import { sectionVisibility } from "@/lib/site-sections";
import { absoluteUrl } from "@/lib/site-url";
import { createPublicSupabaseClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/katalogi"), changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/o-artyscie"), changeFrequency: "monthly", priority: 0.8 },
  ];
  if (sectionVisibility.gallery) {
    entries.push({ url: absoluteUrl("/galeria"), changeFrequency: "weekly", priority: 0.7 });
  }
  if (sectionVisibility.order) {
    entries.push({ url: absoluteUrl("/zamow"), changeFrequency: "monthly", priority: 0.8 });
  }
  if (sectionVisibility.exhibitions) {
    entries.push({ url: absoluteUrl("/wystawy"), changeFrequency: "weekly", priority: 0.7 });
  }
  if (sectionVisibility.certification) {
    entries.push({ url: absoluteUrl("/certyfikacja"), changeFrequency: "monthly", priority: 0.4 });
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
      entries.push({
        url: absoluteUrl(`/dziela/${artwork.slug}`),
        lastModified: artwork.createdAt ? new Date(artwork.createdAt) : undefined,
        changeFrequency: "monthly",
        priority: 0.8,
      });
    }

    const catalogs = buildDimensionCatalogs(artworks, catalogTags, "Katalog");
    for (const catalog of catalogs) {
      entries.push({
        url: absoluteUrl(`/katalogi?katalog=${encodeURIComponent(catalog.slug)}`),
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    if (!roomsResult.error) {
      for (const room of (roomsResult.data ?? []) as { slug: string; updated_at?: string | null }[]) {
        entries.push({
          url: absoluteUrl(`/galeria/${room.slug}`),
          lastModified: room.updated_at ? new Date(room.updated_at) : undefined,
          changeFrequency: "monthly",
          priority: 0.5,
        });
      }
    }

    if (sectionVisibility.exhibitions && !exhibitionsResult.error) {
      for (const exhibition of (exhibitionsResult.data ?? []) as { slug: string; updated_at?: string | null }[]) {
        entries.push({
          url: absoluteUrl(`/wystawy/${exhibition.slug}`),
          lastModified: exhibition.updated_at ? new Date(exhibition.updated_at) : undefined,
          changeFrequency: "monthly",
          priority: 0.6,
        });
      }
    }
  } catch {
    // Keep the core pages available if Supabase is temporarily unreachable.
  }

  return entries;
}
