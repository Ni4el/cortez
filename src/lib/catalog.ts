export type SaleMode = "direct" | "inquiry" | "none";

export type Artwork = {
  id: string;
  slug: string;
  title?: string;
  description?: string;
  year?: string;
  method?: "Olej na płycie" | "Olej na płótnie" | "Ołówek na papierze";
  size?: string;
  place?: string;
  frame?: boolean;
  colors?: string;
  author?: string;
  availability: "available" | "reserved" | "sold" | "gifted" | "not_for_sale";
  isPublished: boolean;
  isMain: boolean;
  saleMode: SaleMode;
  price?: number;
  createdAt?: string;
  order?: number;
  tags: ArtworkTag[];
  images: MediaAsset[];
  thumbnail?: MediaAsset;
  wallView?: MediaAsset;
  highResolutionView?: MediaAsset;
};

export type ArtworkTag = {
  id: string;
  name: string;
  isVisible?: boolean;
};

export function artworkHasAllTags(artwork: Pick<Artwork, "tags">, tagIds: string[]) {
  if (!tagIds.length) return true;
  const artworkTagIds = new Set(artwork.tags.map((tag) => tag.id));
  return tagIds.every((tagId) => artworkTagIds.has(tagId));
}

export type MediaAsset = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type Exhibition = {
  id: string;
  slug: string;
  title: string;
  venue?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  images: MediaAsset[];
  image?: MediaAsset;
};

export type HotspotPoint = {
  x: number;
  y: number;
};

export type RoomHotspot = {
  id: string;
  type: "artwork" | "room";
  points: HotspotPoint[];
  label: string;
  artworkId?: string;
  artworkSlug?: string;
  targetRoomId?: string;
  targetRoomSlug?: string;
};

export type Room = {
  id: string;
  slug: string;
  label?: string;
  image: MediaAsset;
  isPublished: boolean;
  kind: "room" | "view";
  artworkSlug?: string;
  artworkTitle?: string;
  parentRoomId?: string;
  parentRoomSlug?: string;
  isPrimary?: boolean;
  hotspots: RoomHotspot[];
};

export function isPublicArtwork(artwork: Artwork) {
  return artwork.isPublished;
}

export function canOfferDirectSale(artwork: Artwork) {
  return (
    isPublicArtwork(artwork) &&
    artwork.availability === "available" &&
    artwork.saleMode === "direct" &&
    typeof artwork.price === "number"
  );
}

export const availabilityLabels: Record<Artwork["availability"], string> = {
  available: "Dostępne",
  reserved: "Zarezerwowane",
  sold: "Sprzedane",
  gifted: "Podarowane",
  not_for_sale: "Nie na sprzedaż",
};

export function formatPrice(price: number, currency: string, format: { format_locale: string; symbol_position: string; max_fraction_digits: number }): string {
  const maximumFractionDigits = format.max_fraction_digits;
  const minimumFractionDigits = Number.isInteger(price) ? 0 : maximumFractionDigits;
  const options = { minimumFractionDigits, maximumFractionDigits, useGrouping: "always" as const };
  const formatter = new Intl.NumberFormat(format.format_locale, { ...options, style: "currency", currency, currencyDisplay: "narrowSymbol" });
  if (format.symbol_position === "after_no_space") {
    const symbol = formatter.formatToParts(price).find((part) => part.type === "currency")?.value ?? currency;
    return new Intl.NumberFormat(format.format_locale, options).format(price) + symbol;
  }
  return formatter.format(price);
}

export function parseArtworkDimensions(size?: string): { width: number; height: number; area: number } {
  if (!size) return { width: 0, height: 0, area: 0 };
  const match = size.match(/(\d+(?:[.,]\d+)?)\s*[×xX*]\s*(\d+(?:[.,]\d+)?)/);
  if (!match) return { width: 0, height: 0, area: 0 };
  const width = parseFloat(match[1].replace(",", "."));
  const height = parseFloat(match[2].replace(",", "."));
  if (isNaN(width) || isNaN(height)) return { width: 0, height: 0, area: 0 };
  return { width, height, area: width * height };
}

export function roundArtworkDimension(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const rounded = value < 25 ? Math.round(value / 5) * 5 : Math.ceil(value / 5) * 5;
  return Math.max(5, rounded);
}

export function normalizeArtworkDimensions(size?: string): { width: number; height: number; area: number } {
  const exact = parseArtworkDimensions(size);
  if (exact.width <= 0 || exact.height <= 0) return exact;
  const width = roundArtworkDimension(exact.width);
  const height = roundArtworkDimension(exact.height);
  return { width, height, area: width * height };
}

export function normalizeArtworkSize(size?: string): string | undefined {
  const trimmed = size?.trim();
  if (!trimmed) return undefined;
  const { width, height } = normalizeArtworkDimensions(trimmed);
  return width > 0 && height > 0 ? `${width} x ${height}` : trimmed;
}

export function getArtworkSizeCategory(size?: string): "small" | "medium" | "large" | undefined {
  const { width, height } = normalizeArtworkDimensions(size);
  if (width <= 0 || height <= 0) return undefined;
  const longestSide = Math.max(width, height);
  if (longestSide < 40) return "small";
  if (longestSide < 90) return "medium";
  return "large";
}

export function getArtworkOrientation(size?: string): "vertical" | "horizontal" | undefined {
  const { width, height } = normalizeArtworkDimensions(size);
  if (width <= 0 || height <= 0 || width === height) return undefined;
  return width > height ? "vertical" : "horizontal";
}

export function sortArtworksBySizeDescending(artworks: Artwork[]): Artwork[] {
  return [...artworks].sort((a, b) => {
    const dimensionsA = normalizeArtworkDimensions(a.size);
    const dimensionsB = normalizeArtworkDimensions(b.size);
    if (dimensionsB.area !== dimensionsA.area) {
      return dimensionsB.area - dimensionsA.area;
    }
    const maxDimA = Math.max(dimensionsA.width, dimensionsA.height);
    const maxDimB = Math.max(dimensionsB.width, dimensionsB.height);
    if (maxDimB !== maxDimA) {
      return maxDimB - maxDimA;
    }
    return 0;
  });
}

export type ArtworkSort = "default" | "order-desc" | "year-asc" | "year-desc" | "price-asc" | "price-desc" | "newest";

export function sortArtworks(artworks: Artwork[], sort: ArtworkSort): Artwork[] {
  if (sort === "default") return artworks;
  if (sort === "order-desc") {
    return [...artworks].sort((a, b) => (b.order ?? 0) - (a.order ?? 0) || (a.title ?? "").localeCompare(b.title ?? "", "pl", { sensitivity: "base", numeric: true }));
  }
  return [...artworks].sort((a, b) => {
    if (sort === "year-asc" || sort === "year-desc") {
      const first = a.year?.trim();
      const second = b.year?.trim();
      if (!first || !second) return first ? -1 : second ? 1 : 0;
      const comparison = first.localeCompare(second, "pl", { numeric: true });
      return sort === "year-asc" ? comparison : -comparison;
    }
    if (sort === "price-asc" || sort === "price-desc") {
      const first = a.price;
      const second = b.price;
      if (first == null || second == null) return first != null ? -1 : second != null ? 1 : 0;
      return sort === "price-asc" ? first - second : second - first;
    }
    const first = a.createdAt ? Date.parse(a.createdAt) : NaN;
    const second = b.createdAt ? Date.parse(b.createdAt) : NaN;
    if (!Number.isFinite(first) || !Number.isFinite(second)) return Number.isFinite(first) ? -1 : Number.isFinite(second) ? 1 : 0;
    return second - first;
  });
}
