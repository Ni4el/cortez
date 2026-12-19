import {
  artworkHasAllTags,
  getArtworkOrientation,
  getArtworkSizeCategory,
  normalizeArtworkSize,
  type Artwork,
} from "@/lib/catalog";

export type ArtworkFilters = {
  availability: string;
  publicationStatus: string;
  place: string;
  year: string;
  method: string;
  priceMax: string;
  frame: string;
  size: string;
  sizeCategory: string;
  orientation: string;
  tags: string[];
};

export const emptyArtworkFilters: ArtworkFilters = {
  availability: "",
  publicationStatus: "",
  place: "",
  year: "",
  method: "",
  priceMax: "",
  frame: "",
  size: "",
  sizeCategory: "",
  orientation: "",
  tags: [],
};

export const artworkFilterTextKeys = [
  "availability",
  "publicationStatus",
  "place",
  "year",
  "method",
  "priceMax",
  "frame",
  "size",
  "sizeCategory",
  "orientation",
] as const;

export const artworkFilterMissingValue = "__missing__";

export function normalizeSearchText(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").trim();
}

export function frameStatus(frame?: boolean) {
  return frame ? "yes" : "no";
}

function uniqueValues(values: (string | undefined)[]) {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value)))).sort((a, b) => a.localeCompare(b, "pl", { numeric: true }));
}

export function filterArtworks<T extends Artwork & { publicationStatus?: string }>(artworks: T[], searchQuery: string, filters: ArtworkFilters): T[] {
  const query = normalizeSearchText(searchQuery);
  return artworks.filter((artwork) => {
    if (query && !normalizeSearchText(`${artwork.title ?? ""} ${artwork.slug}`).includes(query)) return false;
    if (filters.availability && artwork.availability !== filters.availability) return false;
    if (filters.publicationStatus && artwork.publicationStatus !== filters.publicationStatus) return false;
    if (filters.place) {
      const missing = !artwork.place?.trim();
      if (filters.place === artworkFilterMissingValue ? !missing : artwork.place !== filters.place) return false;
    }
    if (filters.year) {
      const missing = !artwork.year?.trim();
      if (filters.year === artworkFilterMissingValue ? !missing : artwork.year !== filters.year) return false;
    }
    if (filters.method) {
      const missing = !artwork.method?.trim();
      if (filters.method === artworkFilterMissingValue ? !missing : artwork.method !== filters.method) return false;
    }
    if (filters.priceMax && (artwork.price == null || artwork.price > Number(filters.priceMax))) return false;
    if (filters.frame && frameStatus(artwork.frame) !== filters.frame) return false;
    if (filters.size) {
      const artworkSize = normalizeArtworkSize(artwork.size);
      if (filters.size === artworkFilterMissingValue ? Boolean(artworkSize) : artworkSize !== filters.size) return false;
    }
    if (filters.sizeCategory && getArtworkSizeCategory(artwork.size) !== filters.sizeCategory) return false;
    if (filters.orientation && getArtworkOrientation(artwork.size) !== filters.orientation) return false;
    const missingTag = filters.tags.includes(artworkFilterMissingValue);
    if (missingTag && artwork.tags.length > 0) return false;
    if (!artworkHasAllTags(artwork, filters.tags.filter((tag) => tag !== artworkFilterMissingValue))) return false;
    return true;
  });
}

export function getArtworkFilterOptions<T extends Artwork>(artworks: T[]) {
  return {
    years: uniqueValues(artworks.map((artwork) => artwork.year)),
    places: uniqueValues(artworks.map((artwork) => artwork.place)),
    methods: uniqueValues(artworks.map((artwork) => artwork.method)),
    sizes: uniqueValues(artworks.map((artwork) => normalizeArtworkSize(artwork.size))),
    tags: Array.from(new Map(artworks.flatMap((artwork) => artwork.tags.map((tag) => [tag.id, tag]))).values())
      .sort((first, second) => first.name.localeCompare(second.name, "pl", { numeric: true })),
  };
}
