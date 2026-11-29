export type ReportArtwork = { id: string; title: string | null; availability: string | null };
export type ReportPrice = { artwork_id: string; currency_code: string; amount: number };
export type ReportSource = { id: string; artwork_id: string; external_product_id: string | null; external_url: string | null; sync_enabled: boolean; created_at?: string };
export type ReportState = { external_source_id: string; external_status: string | null; external_price: number | null; external_currency: string | null; external_quantity: number | null };
export type ReportChange = { id: string; artwork_id: string; change_type: string; old_value: unknown; new_value: unknown };
export type ReportReview = { reason: string; product: { id: string; title: string; url: string; size: string | null; status?: string; price?: number | null; currency?: string | null } };
export type ReportRow = {
  id: string; artwork: ReportArtwork | null; source: ReportSource | null; state: ReportState | null;
  price: number | null; changes: ReportChange[]; review: ReportReview | null;
  reasons: string[]; changed: boolean; missing: boolean; priceDiff: boolean; needsReview: boolean;
};

function knownPrice(value: unknown): boolean {
  return !!value && typeof value === "object" && "amount" in value && (value as { amount: unknown }).amount != null;
}

export function buildAhg36Rows(artworks: ReportArtwork[], prices: ReportPrice[], sources: ReportSource[], states: ReportState[], changes: ReportChange[], reviews: ReportReview[], reportMissing: { id: string }[], reportStartedAt?: string, ignoredProductIds: string[] = []): ReportRow[] {
  const missingIds = new Set(reportMissing.map((item) => item.id));
  const ignoredIds = new Set(ignoredProductIds);
  const rows: ReportRow[] = artworks.map((artwork) => {
    const source = sources.find((item) => item.artwork_id === artwork.id) ?? null;
    const state = source ? states.find((item) => item.external_source_id === source.id) ?? null : null;
    const price = prices.find((item) => item.artwork_id === artwork.id && item.currency_code === "PLN")?.amount ?? null;
    const rowChanges = changes.filter((item) => item.artwork_id === artwork.id);
    const changed = rowChanges.some((item) => item.change_type !== "price" || knownPrice(item.old_value));
    const missing = !source || !state || state.external_status === "missing" || missingIds.has(source.id);
    const priceDiff = price !== null && state?.external_price != null && state.external_currency === "PLN" && price !== state.external_price;
    const reasons: string[] = [];
    if (changed) reasons.push("Zmiana");
    if (!source) reasons.push("Brak powiązania");
    else if (!source.sync_enabled) reasons.push("Synchronizacja wyłączona");
    else if (!state) reasons.push("Brak odczytu");
    else if (state.external_status === "missing") reasons.push("Brak w AHG36");
    else if (missingIds.has(source.id)) reasons.push("Brak w wybranym raporcie");
    if (priceDiff) reasons.push("Różnica cen");
    if (state?.external_status === "available" && state.external_price == null) reasons.push("Brak ceny AHG36");
    if (price == null && state?.external_price != null) reasons.push("Brak ceny Cortez");
    if (!changed && rowChanges.some((item) => item.change_type === "price" && !knownPrice(item.old_value))) reasons.push("Pierwszy odczyt ceny");
    return { id: artwork.id, artwork, source, state, price, changes: rowChanges, review: null, reasons,
      changed, missing: missing || (state?.external_status === "available" && state.external_price == null) || (price == null && state?.external_price != null),
      priceDiff, needsReview: false };
  });
  reviews.forEach((review, index) => {
    if (ignoredIds.has(review.product.id)) return;
    if (sources.some((source) => source.external_product_id === review.product.id && source.created_at && reportStartedAt && Date.parse(source.created_at) > Date.parse(reportStartedAt))) return;
    rows.push({ id: `review-${review.product.id}-${index}`, artwork: null, source: null, state: null, price: null, changes: [], review,
      reasons: ["Do sprawdzenia"], changed: false, missing: true, priceDiff: false, needsReview: true });
  });
  const priority = (row: ReportRow) => row.changed ? 0 : row.source && row.state?.external_status === "missing" ? 1 : row.needsReview ? 2 : row.missing ? 3 : row.priceDiff ? 4 : 5;
  return rows.sort((a, b) => priority(a) - priority(b) || (a.artwork?.title ?? a.review?.product.title ?? "").localeCompare(b.artwork?.title ?? b.review?.product.title ?? "", "pl", { sensitivity: "base", numeric: true }));
}

export function filterAhg36Rows(rows: ReportRow[], filter: string, query: string): ReportRow[] {
  const search = query.trim().toLocaleLowerCase("pl");
  return rows.filter((row) => {
    const text = [row.artwork?.title, row.review?.product.title, row.source?.external_product_id, row.review?.product.id].filter(Boolean).join(" ").toLocaleLowerCase("pl");
    if (search && !text.includes(search)) return false;
    if (filter === "attention") return row.changed || row.missing || row.priceDiff || row.needsReview;
    if (filter === "changes") return row.changed;
    if (filter === "missing") return row.missing;
    if (filter === "prices") return row.priceDiff;
    if (filter === "review") return row.needsReview;
    return true;
  });
}
