import type { Artwork, MediaAsset } from "@/lib/catalog";

export const GRID_UNIT_CM = 5;

export type DimensionCatalogView = "compact" | "wall";

export type DimensionCatalogTag = {
  catalogId?: string;
  tagId?: string | null;
  name: string;
  label: string | null;
  sortOrder: number;
  works?: { artworkId: string; isVisible: boolean }[];
};

export type DimensionArtwork = {
  artwork: Artwork;
  thumbnail: MediaAsset;
  widthCm: number;
  heightCm: number;
  areaCm2: number;
};

export type DimensionCatalog = {
  catalogId: string;
  tagId: string | null;
  slug: string;
  tagName: string;
  title: string;
  eyebrow: string;
  description: string;
  items: DimensionArtwork[];
};

export function normalizeTagName(value: string) {
  return value
    .toLocaleLowerCase("pl")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/\s+/g, " ")
    .trim();
}

export function findCatalogBySlug(catalogs: DimensionCatalog[], requestedCatalog: string | null | undefined) {
  if (!requestedCatalog) return null;
  const requested = normalizeTagName(requestedCatalog);
  return catalogs.find((catalog) => (
    catalog.slug === requestedCatalog
    || catalog.catalogId === requestedCatalog
    || catalog.tagId === requestedCatalog
    || normalizeTagName(catalog.title) === requested
    || normalizeTagName(catalog.tagName) === requested
  )) ?? null;
}

function displayTagName(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toLocaleUpperCase("pl") + trimmed.slice(1);
}

function catalogSlug(title: string, tagName: string, index: number, usedSlugs: Set<string>) {
  const base = normalizeTagName(title || tagName).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `katalog-${index + 1}`;
  let slug = base;
  let suffix = 2;
  while (usedSlugs.has(slug)) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  usedSlugs.add(slug);
  return slug;
}

function toRoman(value: number) {
  if (!Number.isFinite(value) || value <= 0) return String(value);
  const numerals: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let remainder = Math.floor(value);
  let result = "";
  for (const [number, symbol] of numerals) {
    while (remainder >= number) {
      result += symbol;
      remainder -= number;
    }
  }
  return result;
}

function parseSizePair(size?: string): { a: number; b: number } | null {
  if (!size) return null;
  const match = size.replace(/,/g, ".").match(/(\d+(?:\.\d+)?)\s*[×xX*]\s*(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return null;
  return { a, b };
}

export function normalizeDimensionToGrid(value: number) {
  return Math.max(GRID_UNIT_CM, Math.round(value / GRID_UNIT_CM) * GRID_UNIT_CM);
}

/**
 * Artwork sizes in the catalogue are stored mainly as "height × width" (e.g. 50 × 40 cm),
 * but a few records use the opposite order. The thumbnail orientation is used only to
 * disambiguate those records. Dimensions are then snapped to the same 5 cm grid that is
 * used by catalogue filters, so the mosaic can tile without irregular holes.
 */
export function getArtworkDimensionsCm(
  artwork: Pick<Artwork, "size" | "thumbnail">,
): { widthCm: number; heightCm: number; areaCm2: number } | null {
  const parsed = parseSizePair(artwork.size);
  if (!parsed) return null;

  const heightFirst = { widthCm: parsed.b, heightCm: parsed.a };
  const widthFirst = { widthCm: parsed.a, heightCm: parsed.b };
  let chosen = heightFirst;

  const thumbnail = artwork.thumbnail;
  if (parsed.a !== parsed.b && thumbnail?.width && thumbnail?.height) {
    const imageAspect = thumbnail.width / thumbnail.height;
    const score = (dimensions: { widthCm: number; heightCm: number }) =>
      Math.abs(Math.log(dimensions.widthCm / dimensions.heightCm / imageAspect));
    if (score(widthFirst) + 0.12 < score(heightFirst)) chosen = widthFirst;
  }

  const widthCm = normalizeDimensionToGrid(chosen.widthCm);
  const heightCm = normalizeDimensionToGrid(chosen.heightCm);
  return { widthCm, heightCm, areaCm2: widthCm * heightCm };
}

function compareDimensionArtworks(first: DimensionArtwork, second: DimensionArtwork) {
  return (
    second.areaCm2 - first.areaCm2 ||
    Math.max(second.widthCm, second.heightCm) - Math.max(first.widthCm, first.heightCm)
  );
}

export function buildDimensionCatalogs(artworks: Artwork[], catalogTags: DimensionCatalogTag[], catalogLabel = "Katalog"): DimensionCatalog[] {
  const usedSlugs = new Set<string>();

  return [...catalogTags]
    .sort((first, second) => first.sortOrder - second.sortOrder || first.name.localeCompare(second.name, "pl"))
    .map((catalogTag, index) => {
      const title = catalogTag.label?.trim() || displayTagName(catalogTag.name);
      const catalogId = catalogTag.catalogId ?? catalogTag.tagId ?? `catalog-${index + 1}`;
      const tagId = catalogTag.tagId ?? null;
      const directWorks = new Map((catalogTag.works ?? []).map((work) => [work.artworkId, work.isVisible !== false]));
      const unique = new Map<string, DimensionArtwork>();

      for (const artwork of artworks) {
        if (!artwork.isPublished || !artwork.title || !artwork.thumbnail) continue;
        const artworkTag = tagId ? artwork.tags.find((tag) => tag.id === tagId) : undefined;
        const hasDirectWork = directWorks.has(artwork.id);
        if (!artworkTag && !hasDirectWork) continue;
        const visible = hasDirectWork ? directWorks.get(artwork.id) !== false : artworkTag?.isVisible !== false;
        if (!visible) continue;

        const dimensions = getArtworkDimensionsCm(artwork);
        if (!dimensions) continue;
        if (unique.has(artwork.slug)) continue;

        unique.set(artwork.slug, {
          artwork,
          thumbnail: artwork.thumbnail,
          ...dimensions,
        });
      }

      return {
        catalogId,
        tagId,
        slug: catalogSlug(title, catalogTag.name, index, usedSlugs),
        tagName: catalogTag.name,
        title,
        eyebrow: `${catalogLabel} ${toRoman(index + 1)}`,
        description: tagId ? `Obrazy oznaczone tagiem ${catalogTag.name}.` : `Wybrane dzieła w katalogu ${title}.`,
        items: [...unique.values()].sort(compareDimensionArtworks),
      };
    });
}

export type PackedDimensionArtwork = DimensionArtwork & {
  columnStart: number;
  rowStart: number;
  columnSpan: number;
  rowSpan: number;
};

type MutableGridTile = PackedDimensionArtwork & {
  baseArea: number;
  growth: number;
};

export type PackedDimensionLayout = {
  items: PackedDimensionArtwork[];
  columns: number;
  cellSize: number;
  gap: number;
};

function pageWidthForLayout(containerWidth: number, itemCount: number) {
  if (itemCount <= 5) return 90;
  const viewportWidth = containerWidth < 460 ? 105 : containerWidth < 700 ? 125 : containerWidth < 960 ? 150 : containerWidth < 1220 ? 175 : 200;
  return itemCount <= 10 ? Math.min(viewportWidth, 130) : viewportWidth;
}

/**
 * Builds a dense grid made of 5 cm cells. Normalised dimensions map directly to
 * column/row spans, so the works tile like tetris blocks. A short expansion pass
 * then lets neighbouring works absorb the remaining single-cell holes, which may
 * crop an image slightly but keeps the board free of visible gaps.
 */
export function packDimensionLayout(items: DimensionArtwork[], containerWidth: number): PackedDimensionLayout {
  const preferredGap = containerWidth < 560 ? 8 : containerWidth < 900 ? 10 : 12;
  if (!items.length || containerWidth <= 0) {
    return { items: [], columns: 1, cellSize: 1, gap: preferredGap };
  }

  const widestCm = Math.max(...items.map((item) => item.widthCm));
  const pageWidthCm = Math.max(widestCm, pageWidthForLayout(containerWidth, items.length));
  const columns = Math.max(1, Math.round(pageWidthCm / GRID_UNIT_CM));
  const gap = Math.min(preferredGap, containerWidth / Math.max(columns * 3, 1));
  const cellSize = Math.max(1, (containerWidth - gap * (columns - 1)) / columns);
  const sorted = [...items].sort(compareDimensionArtworks);

  const tiles: MutableGridTile[] = sorted.map((item) => {
    const columnSpan = Math.max(1, Math.min(columns, Math.round(item.widthCm / GRID_UNIT_CM)));
    const rowSpan = Math.max(1, Math.round(item.heightCm / GRID_UNIT_CM));
    return {
      ...item,
      columnStart: 0,
      rowStart: 0,
      columnSpan,
      rowSpan,
      baseArea: columnSpan * rowSpan,
      growth: 0,
    };
  });

  const grid: (MutableGridTile | null)[][] = [];
  const ensureRow = (row: number) => {
    while (grid.length <= row) grid.push(new Array(columns).fill(null));
  };
  const getCell = (row: number, column: number) => {
    ensureRow(row);
    return grid[row][column];
  };
  const fill = (row: number, column: number, rowSpan: number, columnSpan: number, tile: MutableGridTile) => {
    for (let currentRow = row; currentRow < row + rowSpan; currentRow += 1) {
      ensureRow(currentRow);
      for (let currentColumn = column; currentColumn < column + columnSpan; currentColumn += 1) {
        grid[currentRow][currentColumn] = tile;
      }
    }
  };
  const isFree = (row: number, column: number, rowSpan: number, columnSpan: number) => {
    if (row < 0 || column < 0 || column + columnSpan > columns) return false;
    for (let currentRow = row; currentRow < row + rowSpan; currentRow += 1) {
      for (let currentColumn = column; currentColumn < column + columnSpan; currentColumn += 1) {
        if (getCell(currentRow, currentColumn)) return false;
      }
    }
    return true;
  };

  for (const tile of tiles) {
    let placed = false;
    for (let row = 0; !placed; row += 1) {
      ensureRow(row + tile.rowSpan - 1);
      for (let column = 0; column <= columns - tile.columnSpan; column += 1) {
        if (!isFree(row, column, tile.rowSpan, tile.columnSpan)) continue;
        tile.rowStart = row;
        tile.columnStart = column;
        fill(row, column, tile.rowSpan, tile.columnSpan, tile);
        placed = true;
        break;
      }
    }
  }

  const countRows = () => tiles.reduce((max, tile) => Math.max(max, tile.rowStart + tile.rowSpan), 0);

  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false;
    const occupiedRows = countRows();
    for (let row = 0; row < occupiedRows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        if (getCell(row, column)) continue;

        const candidates: { tile: MutableGridTile; direction: "right" | "left" | "down" | "up"; area: number }[] = [];
        for (const tile of tiles) {
          const area = tile.columnSpan * tile.rowSpan;
          const maxArea = Math.max(tile.baseArea + 2, Math.ceil(tile.baseArea * 1.25));
          if (tile.growth >= maxArea - tile.baseArea) continue;

          if (tile.columnStart + tile.columnSpan === column && row >= tile.rowStart && row < tile.rowStart + tile.rowSpan && isFree(tile.rowStart, column, tile.rowSpan, 1)) {
            candidates.push({ tile, direction: "right", area });
          }
          if (tile.columnStart === column + 1 && row >= tile.rowStart && row < tile.rowStart + tile.rowSpan && isFree(tile.rowStart, column, tile.rowSpan, 1)) {
            candidates.push({ tile, direction: "left", area });
          }
          if (tile.rowStart + tile.rowSpan === row && column >= tile.columnStart && column < tile.columnStart + tile.columnSpan && isFree(row, tile.columnStart, 1, tile.columnSpan)) {
            candidates.push({ tile, direction: "down", area });
          }
          if (tile.rowStart === row + 1 && column >= tile.columnStart && column < tile.columnStart + tile.columnSpan && isFree(row, tile.columnStart, 1, tile.columnSpan)) {
            candidates.push({ tile, direction: "up", area });
          }
        }

        if (!candidates.length) continue;
        candidates.sort((first, second) => second.area - first.area);
        const { tile, direction } = candidates[0];
        if (direction === "right") {
          fill(tile.rowStart, tile.columnStart + tile.columnSpan, tile.rowSpan, 1, tile);
          tile.columnSpan += 1;
        } else if (direction === "left") {
          fill(tile.rowStart, column, tile.rowSpan, 1, tile);
          tile.columnStart -= 1;
          tile.columnSpan += 1;
        } else if (direction === "down") {
          fill(tile.rowStart + tile.rowSpan, tile.columnStart, 1, tile.columnSpan, tile);
          tile.rowSpan += 1;
        } else {
          fill(row, tile.columnStart, 1, tile.columnSpan, tile);
          tile.rowStart -= 1;
          tile.rowSpan += 1;
        }
        tile.growth += 1;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return { items: tiles, columns, cellSize, gap };
}

export function formatArtworkCount(count: number) {
  if (count === 1) return "1 dzieło";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return `${count} dzieła`;
  }
  return `${count} dzieł`;
}
