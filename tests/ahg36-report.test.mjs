import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAhg36Rows, filterAhg36Rows } from "../src/lib/ahg36-report.ts";

const artworks = [
  { id: "z", title: "Żaba", availability: "available" },
  { id: "a", title: "Arbuz", availability: "sold" },
  { id: "b", title: "Brzoza", availability: "available" },
];
const prices = [{ artwork_id: "a", currency_code: "PLN", amount: 0 }, { artwork_id: "z", currency_code: "PLN", amount: 100 }];
const sources = [
  { id: "sa", artwork_id: "a", external_product_id: "1", external_url: null, sync_enabled: true, created_at: "2026-01-01T00:00:00Z" },
  { id: "sz", artwork_id: "z", external_product_id: "2", external_url: null, sync_enabled: true, created_at: "2026-01-01T00:00:00Z" },
];
const states = [
  { external_source_id: "sa", external_status: "missing", external_price: 0, external_currency: "PLN", external_quantity: null },
  { external_source_id: "sz", external_status: "available", external_price: 120, external_currency: "PLN", external_quantity: null },
];

test("zmiany i braki są przed pozostałymi pozycjami", () => {
  const changes = [{ id: "c", artwork_id: "z", change_type: "status", old_value: "available", new_value: "sold" }];
  const rows = buildAhg36Rows(artworks, prices, sources, states, changes, [], []);
  assert.deepEqual(rows.map((row) => row.id), ["z", "a", "b"]);
  assert.equal(rows[0].changed, true);
  assert.equal(rows[1].price, 0);
  assert.ok(rows[1].reasons.includes("Brak w AHG36"));
  assert.ok(rows[2].reasons.includes("Brak powiązania"));
  assert.deepEqual(filterAhg36Rows(rows, "changes", "").map((row) => row.id), ["z"]);
  assert.deepEqual(filterAhg36Rows(rows, "prices", "").map((row) => row.id), []);
  assert.deepEqual(filterAhg36Rows(rows, "missing", "").map((row) => row.id), ["a", "b"]);
  assert.deepEqual(filterAhg36Rows(rows, "all", "żAB").map((row) => row.id), ["z"]);
});

test("ceny nie są sprawdzane ani pokazywane w raporcie", () => {
  const changes = [{ id: "c", artwork_id: "z", change_type: "price", old_value: { amount: null, currency: null }, new_value: { amount: 120, currency: "PLN" } }];
  const row = buildAhg36Rows(artworks, prices, sources, states, changes, [], []).find((item) => item.id === "z");
  assert.equal(row.changed, false);
  assert.equal(row.priceDiff, false);
  assert.equal(row.missing, false);
  assert.deepEqual(row.changes, []);
  assert.ok(!row.reasons.some((reason) => /cen/i.test(reason)));
  const rows = buildAhg36Rows(artworks, prices, sources, states, changes, [], []);
  assert.deepEqual(filterAhg36Rows(rows, "default", ""), []);
  assert.deepEqual(filterAhg36Rows(rows, "prices", ""), []);
});

test("domyślny raport pokazuje zmianę dostępny→sprzedany i nowe dostępne bez linku", () => {
  const defaultArtworks = [
    { id: "sold-change", title: "Sprzedany", availability: "reserved" },
    { id: "missing-reserved", title: "Zaginiony", availability: "reserved" },
    { id: "existing", title: "Powiązany", availability: "available" },
  ];
  const defaultPrices = [
    { artwork_id: "sold-change", currency_code: "PLN", amount: 999 },
    { artwork_id: "missing-reserved", currency_code: "PLN", amount: 100 },
    { artwork_id: "existing", currency_code: "PLN", amount: 100 },
  ];
  const defaultSources = [
    { id: "s-sold", artwork_id: "sold-change", external_product_id: "10", external_url: "https://example.test/10", sync_enabled: true, created_at: "2026-01-01T00:00:00Z" },
    { id: "s-missing", artwork_id: "missing-reserved", external_product_id: "11", external_url: "https://example.test/11", sync_enabled: true, created_at: "2026-01-01T00:00:00Z" },
    { id: "s-existing", artwork_id: "existing", external_product_id: "linked", external_url: "https://example.test/linked", sync_enabled: true, created_at: "2026-01-01T00:00:00Z" },
  ];
  const defaultStates = [
    { external_source_id: "s-sold", external_status: "sold", external_price: 100, external_currency: "PLN", external_quantity: null },
    { external_source_id: "s-missing", external_status: "missing", external_price: 100, external_currency: "PLN", external_quantity: null },
    { external_source_id: "s-existing", external_status: "available", external_price: 120, external_currency: "PLN", external_quantity: null },
  ];
  const defaultChanges = [
    { id: "c1", artwork_id: "sold-change", change_type: "status", old_value: "available", new_value: "reserved" },
    { id: "c2", artwork_id: "sold-change", change_type: "price", old_value: { amount: 50, currency: "PLN" }, new_value: { amount: 100, currency: "PLN" } },
    { id: "c3", artwork_id: "missing-reserved", change_type: "status", old_value: "available", new_value: "reserved" },
    { id: "c4", artwork_id: "existing", change_type: "price", old_value: { amount: 100, currency: "PLN" }, new_value: { amount: 120, currency: "PLN" } },
  ];
  const reviews = [
    { reason: "Brak bezpiecznego dopasowania", product: { id: "new", title: "Nowy dostępny", url: "https://example.test/new", size: null, status: "available" } },
    { reason: "Archiwum nie podaje tytułu; wymagane powiązanie ręczne", product: { id: "archive", title: "AHG36 #archive", url: "https://example.test/archive", size: null, status: "sold" } },
    { reason: "Brak bezpiecznego dopasowania", product: { id: "linked", title: "Powiązany", url: "https://example.test/linked", size: null, status: "available" } },
  ];
  const rows = buildAhg36Rows(defaultArtworks, defaultPrices, defaultSources, defaultStates, defaultChanges, reviews, [], "2026-01-01T00:00:00Z");
  const visible = filterAhg36Rows(rows, undefined, "");
  assert.deepEqual(visible.map((row) => row.review?.product.id ?? row.id).sort(), ["new", "sold-change"]);
  assert.deepEqual(filterAhg36Rows(rows, "attention", "").map((row) => row.review?.product.id ?? row.id).sort(), ["new", "sold-change"]);
  assert.ok(filterAhg36Rows(rows, "issues", "").length > visible.length);
  assert.ok(visible.find((row) => row.id === "sold-change").soldStatusChange);
  assert.ok(visible.find((row) => row.review?.product.id === "new").newAvailable);
  assert.equal(rows.find((row) => row.id === "existing").changed, false);
  assert.ok(!rows.find((row) => row.id === "existing").reasons.some((reason) => /cen/i.test(reason)));
});

test("ignorowane produkty znikają z kolejki również w starszych raportach", () => {
  const reviews = [
    { reason: "Brak bezpiecznego dopasowania", product: { id: "1", title: "Pierwszy", url: "https://example.test/1", size: null } },
    { reason: "Brak bezpiecznego dopasowania", product: { id: "2", title: "Drugi", url: "https://example.test/2", size: null } },
  ];
  const rows = buildAhg36Rows(artworks, prices, sources, states, [], reviews, [], "2026-01-15T00:00:00Z", ["1"]);
  assert.deepEqual(filterAhg36Rows(rows, "review", "").map((row) => row.review.product.id), ["2"]);
});

test("nierozwiązane konflikty nie znikają, ale później powiązane pozycje znikają z kolejki", () => {
  const reviews = [
    { reason: "Konflikt", product: { id: "1", title: "Pierwszy", url: "https://example.test", size: null } },
    { reason: "Brak", product: { id: "3", title: "Drugi", url: "https://example.test", size: null } },
  ];
  const lateSource = { id: "s3", artwork_id: "b", external_product_id: "3", external_url: null, sync_enabled: true, created_at: "2026-02-01T00:00:00Z" };
  const rows = buildAhg36Rows(artworks, prices, [...sources, lateSource], states, [], reviews, [], "2026-01-15T00:00:00Z");
  const reviewRows = filterAhg36Rows(rows, "review", "");
  assert.equal(reviewRows.length, 1);
  assert.equal(reviewRows[0].review.product.id, "1");
});
