import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildDimensionCatalogs,
  getArtworkDimensionsCm,
  normalizeTagName,
  packDimensionLayout,
} from "../src/lib/dimension-catalogs.ts";

const thumbnail = (width, height) => ({ src: "https://example.test/art.webp", alt: "Obraz", width, height });
const tagIds = {
  "pejzaż": "tag-pejzaz",
  "pejzaż górski": "tag-pejzaz-gorski",
  "żyd": "tag-zyd",
  "Żydzi": "tag-zydzi",
  "martwa natura": "tag-martwa-natura",
};
const artwork = (id, slug, size, tagNames) => ({
  id,
  slug,
  title: slug,
  size,
  isPublished: true,
  thumbnail: thumbnail(1200, 900),
  tags: tagNames.map((name) => ({ id: tagIds[name] ?? name, name })),
});

test("nazwy tagów są normalizowane bez polskich znaków", () => {
  assert.equal(normalizeTagName("Pejzaż Górski"), "pejzaz gorski");
  assert.equal(normalizeTagName("Żydzi"), "zydzi");
  assert.equal(normalizeTagName("żyd"), "zyd");
});

test("wymiary są odczytywane jako wysokość × szerokość, korygowane obrazem i normalizowane do 5 cm", () => {
  assert.deepEqual(getArtworkDimensionsCm({ size: "50 × 40 cm", thumbnail: thumbnail(800, 1000) }), {
    widthCm: 40,
    heightCm: 50,
    areaCm2: 2000,
  });
  assert.deepEqual(getArtworkDimensionsCm({ size: "22,5 x 31 cm", thumbnail: thumbnail(800, 1200) }), {
    widthCm: 25,
    heightCm: 30,
    areaCm2: 750,
  });
  assert.deepEqual(getArtworkDimensionsCm({ size: "48 x 27,8 cm", thumbnail: thumbnail(1200, 700) }), {
    widthCm: 50,
    heightCm: 30,
    areaCm2: 1500,
  });
  assert.equal(getArtworkDimensionsCm({ size: "brak wymiaru", thumbnail: thumbnail(800, 1000) }), null);
});

test("katalogi wynikają z wybranych tagów, pomijają dzieła bez wymiarów i ukryte", () => {
  const hidden = artwork("7", "pejzaz-ukryty", "30 × 40 cm", ["pejzaż"]);
  hidden.tags[0].isVisible = false;

  const catalogs = buildDimensionCatalogs([
    artwork("1", "pejzaz-a", "30 × 40 cm", ["pejzaż"]),
    artwork("2", "pejzaz-bez-wymiaru", undefined, ["pejzaż"]),
    artwork("3", "zyd-a", "30 × 40 cm", ["żyd"]),
    artwork("4", "zyd-b", "20 × 30 cm", ["Żydzi"]),
    artwork("5", "pejzaz-gorski", "20 × 30 cm", ["pejzaż górski"]),
    artwork("6", "inny", "20 × 30 cm", ["martwa natura"]),
    hidden,
  ], [
    { tagId: "tag-pejzaz", name: "pejzaż", label: "Pejzaż", sortOrder: 0 },
    { tagId: "tag-zyd", name: "żyd", label: "Żydzi", sortOrder: 1 },
  ]);

  assert.deepEqual(catalogs.map((catalog) => catalog.slug), ["pejzaz", "zydzi"]);
  assert.equal(catalogs[0].title, "Pejzaż");
  assert.equal(catalogs[1].title, "Żydzi");
  assert.deepEqual(catalogs[0].items.map((item) => item.artwork.slug), ["pejzaz-a"]);
  assert.deepEqual(catalogs[1].items.map((item) => item.artwork.slug), ["zyd-a"]);
});

test("numeracja katalogów używa cyfr rzymskich również powyżej X", () => {
  const catalogs = buildDimensionCatalogs([], Array.from({ length: 11 }, (_, index) => ({
    tagId: `tag-${index + 1}`,
    name: `tag ${index + 1}`,
    label: `Katalog ${index + 1}`,
    sortOrder: index,
  })));
  assert.equal(catalogs[9].eyebrow, "Katalog X");
  assert.equal(catalogs[10].eyebrow, "Katalog XI");
});

test("układ używa wymiarów znormalizowanych do siatki 5 cm", () => {
  const items = [
    { artwork: artwork("1", "a", "30 × 60 cm", ["pejzaż"]), thumbnail: thumbnail(1200, 900), widthCm: 60, heightCm: 30, areaCm2: 1800 },
    { artwork: artwork("2", "b", "30 × 30 cm", ["pejzaż"]), thumbnail: thumbnail(900, 900), widthCm: 30, heightCm: 30, areaCm2: 900 },
    { artwork: artwork("3", "c", "30 × 30 cm", ["pejzaż"]), thumbnail: thumbnail(900, 900), widthCm: 30, heightCm: 30, areaCm2: 900 },
    { artwork: artwork("4", "d", "30 × 120 cm", ["pejzaż"]), thumbnail: thumbnail(1200, 300), widthCm: 120, heightCm: 30, areaCm2: 3600 },
    { artwork: artwork("5", "e", "30 × 25 cm", ["pejzaż"]), thumbnail: thumbnail(800, 960), widthCm: 25, heightCm: 30, areaCm2: 750 },
    { artwork: artwork("6", "f", "30 × 70 cm", ["pejzaż"]), thumbnail: thumbnail(700, 300), widthCm: 70, heightCm: 30, areaCm2: 2100 },
  ];

  const layout = packDimensionLayout(items, 1000);
  assert.equal(layout.items.length, items.length);
  assert.ok(layout.columns > 0);
  assert.ok(Math.abs(layout.columns * layout.cellSize + (layout.columns - 1) * layout.gap - 1000) < 0.001);

  let occupiedCells = 0;
  for (const item of layout.items) {
    assert.equal(item.widthCm % 5, 0);
    assert.equal(item.heightCm % 5, 0);
    assert.ok(item.columnSpan >= Math.round(item.widthCm / 5));
    assert.ok(item.rowSpan >= Math.round(item.heightCm / 5));
    assert.ok(item.columnStart >= 0 && item.rowStart >= 0);
    assert.ok(item.columnStart + item.columnSpan <= layout.columns);
    occupiedCells += item.columnSpan * item.rowSpan;
  }

  for (let first = 0; first < layout.items.length; first += 1) {
    for (let second = first + 1; second < layout.items.length; second += 1) {
      const a = layout.items[first];
      const b = layout.items[second];
      const overlaps =
        a.columnStart < b.columnStart + b.columnSpan &&
        a.columnStart + a.columnSpan > b.columnStart &&
        a.rowStart < b.rowStart + b.rowSpan &&
        a.rowStart + a.rowSpan > b.rowStart;
      assert.equal(overlaps, false, `${a.artwork.slug} nachodzi na ${b.artwork.slug}`);
    }
  }

  const rows = layout.items.reduce((max, item) => Math.max(max, item.rowStart + item.rowSpan), 0);
  assert.ok(occupiedCells / (layout.columns * rows) > 0.9);
});
