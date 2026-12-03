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

export type RoomHotspot = {
  id: string;
  type: "artwork" | "room";
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  artworkId?: string;
  targetRoomId?: string;
};

export type Room = {
  id: string;
  slug: string;
  label?: string;
  image: MediaAsset;
  isPublished: boolean;
  isListed?: boolean;
  hotspots: RoomHotspot[];
};

/**
 * Source images supplied with the project are registered here only as
 * unpublished room drafts. Publishing requires an approved label, hotspot
 * map, and valid published targets.
 */
export const rooms: Room[] = [
  {
    id: "room-1",
    slug: "pomieszczenie-1",
    label: "Pomieszczenie 1",
    image: {
      src: "/media/spaces/pomieszczenie_1.jpg",
      alt: "",
      width: 1920,
      height: 1080,
    },
    isPublished: false,
    isListed: true,
    hotspots: [],
  },
  {
    id: "room-2",
    slug: "pomieszczenie-2",
    label: "Pomieszczenie 2",
    image: {
      src: "/media/spaces/pomieszczenie_2.jpg",
      alt: "",
      width: 2752,
      height: 1536,
    },
    isPublished: false,
    isListed: true,
    hotspots: [],
  },
  {
    id: "room-3",
    slug: "pomieszczenie-3",
    label: "Pomieszczenie 3",
    image: {
      src: "/media/spaces/pomieszczenie_3.jpg",
      alt: "",
      width: 2560,
      height: 1429,
    },
    isPublished: false,
    isListed: true,
    hotspots: [],
  },
  {
    id: "room-4",
    slug: "pomieszczenie-4",
    label: "Pomieszczenie 4 — mock",
    image: {
      src: "/media/spaces/pomieszczenie_4.jpg",
      alt: "Widok demonstracyjny pomieszczenia 4",
      width: 1200,
      height: 632,
    },
    isPublished: true,
    isListed: true,
    hotspots: [
      {
        id: "room-4-to-wall-4",
        type: "room",
        x: 80,
        y: 44,
        width: 7,
        height: 17,
        label: "Przejdź do widoku ściany 4",
        targetRoomId: "wall-4",
      },
    ],
  },
  {
    id: "wall-4",
    slug: "wall-4",
    label: "Wall 4 — mock",
    image: {
      src: "/media/wall/pomieszczenie_4_obraz.jpg",
      alt: "Widok demonstracyjny ściany 4 z jednym obrazem",
      width: 1536,
      height: 1024,
    },
    isPublished: true,
    isListed: false,
    hotspots: [
      {
        id: "wall-4-to-artwork-1",
        type: "artwork",
        x: 50,
        y: 44,
        width: 35,
        height: 40,
        label: "Otwórz mock — obraz 1",
        artworkId: "mock-artwork-1",
      },
    ],
  },
];

export function getPublicRooms() {
  return rooms.filter((room) => room.isPublished && room.isListed !== false);
}

export function getRoomSelectorRooms() {
  return rooms.filter((room) => room.isListed !== false);
}

export function getPublicRoom(slug: string) {
  return rooms.find((room) => room.isPublished && room.slug === slug);
}

export function getPublicRoomById(id: string) {
  return rooms.find((room) => room.isPublished && room.id === id);
}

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
