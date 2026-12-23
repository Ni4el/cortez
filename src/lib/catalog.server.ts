import { unstable_cache } from "next/cache";
import { createPublicSupabaseClient } from "@/lib/supabase/public";
import { getSeoLanguage } from "@/lib/seo";
import type { Artwork, Exhibition, MediaAsset, Room, RoomHotspot } from "@/lib/catalog";
import { parseHotspotPoints } from "@/lib/room-hotspots";

function throwIfError(error: { message: string } | null, action: string): void {
  if (error) throw new Error(`Supabase: ${action}: ${error.message}`);
}

export async function loadPublicArtworks(languageCode: string): Promise<Artwork[]> {
  const supabase = createPublicSupabaseClient();
  const seo = getSeoLanguage(languageCode);
  const { data: records, error } = await supabase
    .from("artworks")
    .select("*")
    .eq("publication_status", "published")
    .order("order")
    .order("created_at", { ascending: false });
  throwIfError(error, "nie udało się pobrać dzieł");
  if (!records?.length) return [];

  const artworkIds = records.map((record) => record.id);
  const language = { code: languageCode };
  const [mediaResult, translationsResult, pricesResult, artworkTagsResult] = await Promise.all([
    supabase.from("media_assets").select("*").in("artwork_id", artworkIds).eq("is_public", true),
    supabase.from("artwork_translations").select("*").in("artwork_id", artworkIds).eq("language_code", languageCode),
    supabase.from("artwork_prices").select("artwork_id,currency_code,amount").in("artwork_id", artworkIds),
    supabase.from("artwork_tags").select("artwork_id, tag_id, is_visible").in("artwork_id", artworkIds),
  ]);
  throwIfError(mediaResult.error, "nie udało się pobrać zdjęć dzieł");
  throwIfError(translationsResult.error, "nie udało się pobrać tłumaczeń dzieł");
  throwIfError(pricesResult.error, "nie udało się pobrać cen dzieł");
  if (artworkTagsResult.error) throw new Error(`Supabase: nie udało się pobrać tagów dzieł: ${artworkTagsResult.error.message}`);
  const assets = mediaResult.data;
  const tagIds = Array.from(new Set((artworkTagsResult.data ?? []).map((link) => link.tag_id)));
  const { data: tags, error: tagsError } = tagIds.length
    ? await supabase.from("tags").select("id, name").in("id", tagIds)
    : { data: [], error: null };
  if (tagsError) throw new Error(`Supabase: nie udało się pobrać nazw tagów: ${tagsError.message}`);
  const tagsById = new Map((tags ?? []).map((tag) => [tag.id, tag.name]));

  return records.map((record) => {
    const translation = translationsResult.data?.find((item) => item.artwork_id === record.id);
    const title = translation?.title?.trim() || record.title;
    const artworkMedia = (assets ?? [])
      .filter((asset) => asset.artwork_id === record.id)
      .sort((first, second) => Number(first.sort_order ?? 0) - Number(second.sort_order ?? 0) || first.created_at.localeCompare(second.created_at));
    const toImage = (asset: NonNullable<typeof assets>[number] | undefined): MediaAsset | undefined => {
      if (!asset) return undefined;
      const { data } = supabase.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path);
      const imageTitle = title || record.title || (language.code === "pl" ? "Obraz" : "Artwork");
      const generatedAlt = seo.artworkImageAlt.replace("{title}", imageTitle);
      const providedAlt = asset.alt_text?.trim();
      const alt = providedAlt && providedAlt !== title && providedAlt !== record.title ? providedAlt : generatedAlt;
      return {
        src: data.publicUrl,
        alt,
        width: asset.width || 1200,
        height: asset.height || 900,
      };
    };
    const wallViewAsset = artworkMedia.find((asset) => asset.role === "wall_view");
    const thumbnailAsset = artworkMedia.find((asset) => asset.role === "thumbnail")
      ?? artworkMedia.find((asset) => asset.id === record.image_id)
      ?? wallViewAsset;
    const prices: Record<string, number> = {};
    for (const price of pricesResult.data ?? []) {
      if (price.artwork_id === record.id) prices[price.currency_code] = price.amount;
    }
    const artwork: Artwork = {
      id: record.id,
      slug: record.slug,
      title: title ?? undefined,
      description: translation?.description?.trim() || record.description || undefined,
      year: record.year ?? undefined,
      method: record.method ?? undefined,
      size: record.size ?? undefined,
      place: record.place ?? undefined,
      frame: record.frame ?? undefined,
      colors: record.colors ?? undefined,
      author: record.author ?? undefined,
      availability: record.availability,
      isPublished: record.publication_status === "published",
      isMain: record.is_main,
      saleMode: record.sale_mode,
      price: prices.PLN,
      prices,
      createdAt: record.created_at,
      updatedAt: record.updated_at ?? record.created_at,
      order: record.order ?? 0,
      tags: (artworkTagsResult.data ?? [])
        .filter((link) => link.artwork_id === record.id)
        .map((link) => ({ id: link.tag_id, name: tagsById.get(link.tag_id), isVisible: link.is_visible !== false }))
        .filter((tag): tag is { id: string; name: string; isVisible: boolean } => Boolean(tag.name)),
      images: artworkMedia
        .filter((asset) => asset.role === "thumbnail" || asset.role === "high_resolution")
        .map((asset) => toImage(asset))
        .filter((image): image is MediaAsset => Boolean(image)),
      thumbnail: toImage(thumbnailAsset),
      wallView: toImage(wallViewAsset),
      highResolutionView: toImage(artworkMedia.find((asset) => asset.role === "high_resolution")),
    };
    return artwork;
  });
}

const getCachedPublicArtworks = unstable_cache(
  (languageCode: string) => loadPublicArtworks(languageCode),
  ["public-artworks-v2"],
  { revalidate: 3600, tags: ["artworks", "catalog"] },
);

export async function getPublicArtworks(languageCode: string): Promise<Artwork[]> {
  return getCachedPublicArtworks(languageCode);
}

export async function getPublicArtwork(slug: string, languageCode: string): Promise<Artwork | undefined> {
  return (await getPublicArtworks(languageCode)).find((artwork) => artwork.slug === slug);
}

export type PublicCatalogTag = {
  catalogId: string;
  tagId: string | null;
  name: string;
  label: string | null;
  sortOrder: number;
  works: { artworkId: string; isVisible: boolean }[];
};

export async function loadPublicCatalogTags(languageCode: string): Promise<PublicCatalogTag[]> {
  const supabase = createPublicSupabaseClient();
  const query = () => supabase
    .from("catalogs")
    .select("id,tag_id,label,label_translations,sort_order")
    .order("sort_order")
    .order("created_at");
  let { data: rows, error } = await query();
  if (error) {
    // The translation column is added by a migration; keep catalogues working
    // on databases where it has not been applied yet.
    const fallback = await supabase
      .from("catalogs")
      .select("id,tag_id,label,sort_order")
      .order("sort_order")
      .order("created_at");
    rows = fallback.data as typeof rows;
    error = fallback.error;
  }
  throwIfError(error, "nie udało się pobrać katalogów publicznych");
  if (!rows?.length) return [];

  const tagIds = Array.from(new Set(rows.map((row) => row.tag_id).filter((id): id is string => Boolean(id))));
  const tagsResult = tagIds.length
    ? await supabase.from("tags").select("id,name").in("id", tagIds)
    : { data: [] as { id: string; name: string }[], error: null };
  if (tagsResult.error) throw new Error(`Supabase: nie udało się pobrać nazw katalogów: ${tagsResult.error.message}`);
  const namesById = new Map((tagsResult.data ?? []).map((tag) => [tag.id, tag.name]));

  const { data: workRows, error: worksError } = await supabase
    .from("catalog_artworks")
    .select("catalog_id,artwork_id,is_visible")
    .in("catalog_id", rows.map((row) => row.id));
  if (worksError) throw new Error(`Supabase: nie udało się pobrać dzieł katalogów: ${worksError.message}`);
  const worksByCatalog = new Map<string, { artworkId: string; isVisible: boolean }[]>();
  for (const work of workRows ?? []) {
    worksByCatalog.set(work.catalog_id, [
      ...(worksByCatalog.get(work.catalog_id) ?? []),
      { artworkId: work.artwork_id, isVisible: work.is_visible !== false },
    ]);
  }

  return rows.flatMap((row) => {
    const tagName = row.tag_id ? namesById.get(row.tag_id) : undefined;
    const name = tagName ?? row.label?.trim() ?? "";
    if (!name) return [];
    const translations = (row.label_translations ?? {}) as unknown as Record<string, string | undefined>;
    const translated = translations[languageCode]?.trim();
    return [{
      catalogId: row.id,
      tagId: row.tag_id ?? null,
      name,
      label: translated || row.label,
      sortOrder: row.sort_order,
      works: worksByCatalog.get(row.id) ?? [],
    }];
  });
}

const getCachedPublicCatalogTags = unstable_cache(
  (languageCode: string) => loadPublicCatalogTags(languageCode),
  ["public-catalog-tags-v1"],
  { revalidate: 3600, tags: ["artworks", "catalog", "catalogs"] },
);

export async function getPublicCatalogTags(languageCode: string): Promise<PublicCatalogTag[]> {
  // Cached for an hour; admin changes invalidate the "catalog" tag immediately.
  return getCachedPublicCatalogTags(languageCode);
}

async function loadPublicRooms(languageCode: string): Promise<Room[]> {
  const supabase = createPublicSupabaseClient();
  const { data: records, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("is_published", true)
    .order("sort_order")
    .order("slug");
  throwIfError(error, "nie udało się pobrać pomieszczeń galerii");
  if (!records?.length) return [];

  const roomIds = records.map((room) => room.id);
  const [mediaResult, hotspotsResult, artworks] = await Promise.all([
    supabase.from("media_assets").select("*").in("room_id", roomIds).eq("role", "room_image").eq("is_public", true),
    supabase.from("room_hotspots").select("*").in("room_id", roomIds),
    getPublicArtworks(languageCode),
  ]);
  throwIfError(mediaResult.error, "nie udało się pobrać zdjęć pomieszczeń");
  throwIfError(hotspotsResult.error, "nie udało się pobrać punktów nawigacyjnych galerii");

  const roomsWithImages = new Set((mediaResult.data ?? []).map((asset) => asset.room_id).filter((id): id is string => Boolean(id)));
  const publicRoomsById = new Map(records.filter((room) => roomsWithImages.has(room.id)).map((room) => [room.id, room]));
  const artworksById = new Map(artworks.map((artwork) => [artwork.id, artwork]));

  return records.flatMap((record) => {
    const imageAsset = mediaResult.data?.find((asset) => asset.room_id === record.id);
    if (!imageAsset) return [];
    const { data: publicUrl } = supabase.storage.from(imageAsset.storage_bucket).getPublicUrl(imageAsset.storage_path);
    const image: MediaAsset = {
      src: publicUrl.publicUrl,
      alt: imageAsset.alt_text || record.label || record.slug,
      width: imageAsset.width || 1200,
      height: imageAsset.height || 800,
    };

    const roomHotspots = (hotspotsResult.data ?? [])
      .filter((hotspot) => hotspot.room_id === record.id)
      .flatMap((hotspot): RoomHotspot[] => {
        const points = parseHotspotPoints(hotspot.points);
        if (!points) return [];

        if (hotspot.kind === "artwork" && hotspot.artwork_id) {
          const artwork = artworksById.get(hotspot.artwork_id);
          if (!artwork) return [];
          return [{
            id: hotspot.id,
            type: "artwork",
            points,
            label: hotspot.accessible_label,
            artworkId: artwork.id,
            artworkSlug: artwork.slug,
          }];
        }

        if (hotspot.kind === "room" && hotspot.target_room_id) {
          const targetRoom = publicRoomsById.get(hotspot.target_room_id);
          if (!targetRoom) return [];
          return [{
            id: hotspot.id,
            type: "room",
            points,
            label: hotspot.accessible_label,
            targetRoomId: targetRoom.id,
            targetRoomSlug: targetRoom.slug,
          }];
        }

        return [];
      });

    const assignedArtwork = record.artwork_id ? artworksById.get(record.artwork_id) : undefined;
    const room: Room = {
      id: record.id,
      slug: record.slug,
      label: record.label ?? undefined,
      image,
      isPublished: record.is_published,
      kind: record.kind === "view" ? "view" : "room",
      artworkSlug: assignedArtwork?.slug,
      artworkTitle: assignedArtwork?.title,
      parentRoomId: record.parent_room_id ?? undefined,
      parentRoomSlug: records.find((candidate) => candidate.id === record.parent_room_id)?.slug,
      isPrimary: record.is_primary,
      hotspots: roomHotspots,
    };
    return [room];
  });
}

export async function getPublicRooms(languageCode: string): Promise<Room[]> {
  return (await loadPublicRooms(languageCode)).filter((room) => room.isPrimary);
}

export async function getPublicRoom(slug: string, languageCode: string): Promise<Room | undefined> {
  return (await loadPublicRooms(languageCode)).find((room) => room.slug === slug);
}

export async function getFramedGalleryArtworks(artworks: Artwork[]): Promise<Artwork[]> {
  const all = artworks;
  const supabase = createPublicSupabaseClient();
  const { data, error } = await supabase
    .from("framed_gallery_artworks")
    .select("artwork_id,sort_order,created_at")
    .order("sort_order")
    .order("created_at");
  if (error) return [];
  const byId = new Map(all.map((artwork) => [artwork.id, artwork]));
  return (data ?? [])
    .map((row) => byId.get(row.artwork_id))
    .filter((artwork): artwork is Artwork => Boolean(artwork && artwork.isPublished && artwork.title && artwork.thumbnail));
}

export async function getLandingFeaturedArtworks(artworks: Artwork[]): Promise<Artwork[]> {
  const all = artworks;
  const supabase = createPublicSupabaseClient();
  const { data, error } = await supabase
    .from("landing_featured_artworks")
    .select("artwork_id,sort_order")
    .order("sort_order")
    .order("created_at");
  throwIfError(error, "nie udało się pobrać wyróżnionych dzieł");
  const byId = new Map(all.map((artwork) => [artwork.id, artwork]));
  return (data ?? [])
    .map((row) => byId.get(row.artwork_id))
    .filter((artwork): artwork is Artwork => Boolean(artwork));
}

async function loadPublicExhibitions(languageCode: string): Promise<Exhibition[]> {
  const supabase = createPublicSupabaseClient();
  const { data: records, error } = await supabase
    .from("exhibitions")
    .select("*")
    .eq("is_published", true)
    .order("sort_order")
    .order("start_date", { ascending: false });
  throwIfError(error, "nie udało się pobrać wystaw");
  if (!records?.length) return [];

  const language = { code: languageCode };
  const { data: translations, error: translationError } = await supabase.from("exhibition_translations").select("*").in("exhibition_id", records.map((record) => record.id)).eq("language_code", languageCode);
  throwIfError(translationError, "nie udało się pobrać tłumaczeń wystaw");

  const { data: assets, error: mediaError } = await supabase
    .from("media_assets")
    .select("*")
    .in("exhibition_id", records.map((record) => record.id))
    .eq("is_public", true)
    .order("sort_order")
    .order("created_at");
  throwIfError(mediaError, "nie udało się pobrać zdjęć wystaw");

  return records.map((record) => {
    const translation = translations?.find((item) => item.exhibition_id === record.id);
    const images = (assets ?? [])
      .filter((item) => item.exhibition_id === record.id)
      .map((asset) => {
        const { data } = supabase.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path);
        return { src: data.publicUrl, alt: language.code === "pl" ? asset.alt_text || record.title : translation?.title?.trim() || record.title, width: asset.width || 1200, height: asset.height || 800 };
      });
    return {
      id: record.id,
      slug: record.slug,
      title: translation?.title?.trim() || record.title,
      venue: record.venue || undefined,
      startDate: record.start_date || undefined,
      endDate: record.end_date || undefined,
      description: translation?.description?.trim() || record.description || undefined,
      images,
      image: images[0],
    };
  });
}

const getCachedPublicExhibitions = unstable_cache(
  (languageCode: string) => loadPublicExhibitions(languageCode),
  ["public-exhibitions-v1"],
  { revalidate: 3600, tags: ["exhibitions", "catalog"] },
);

export async function getPublicExhibitions(languageCode: string): Promise<Exhibition[]> {
  return getCachedPublicExhibitions(languageCode);
}

export async function getPublicExhibition(slug: string, languageCode: string): Promise<Exhibition | undefined> {
  return (await getPublicExhibitions(languageCode)).find((exhibition) => exhibition.slug === slug);
}
