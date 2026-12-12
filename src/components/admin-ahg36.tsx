"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { buildAhg36Rows, filterAhg36Rows, type ReportArtwork, type ReportPrice, type ReportReview, type ReportSource, type ReportState } from "@/lib/ahg36-report";
import type { Database } from "@/lib/supabase/database.types";

type Run = Database["public"]["Tables"]["ahg36_sync_runs"]["Row"];
type Source = Database["public"]["Tables"]["artwork_external_sources"]["Row"];
type Change = Database["public"]["Tables"]["artwork_availability_history"]["Row"];
type IgnoredProduct = Database["public"]["Tables"]["ahg36_ignored_products"]["Row"];
type SyncSettings = Database["public"]["Tables"]["ahg36_sync_settings"]["Row"];
type Report = { review?: ReportReview[]; missing?: { id: string }[]; matched_count?: number; ignored_count?: number; offer_count?: number; archive_count?: number; limitation?: string };

const statusLabels: Record<string, string> = {
  available: "Dostępne", sold: "Sprzedane", reserved: "Zarezerwowane",
  missing: "Nie znaleziono", gifted: "Podarowane", not_for_sale: "Nie na sprzedaż",
};
const money = (amount: number | null | undefined, currency = "PLN") => amount == null ? "Brak danych" : `${new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 }).format(amount)} ${currency}`;
const status = (value: string | null | undefined) => value ? statusLabels[value] ?? value : "Brak danych";
const canIgnoreReview = (reason: string) => reason === "Brak bezpiecznego dopasowania" || reason === "Archiwum nie podaje tytułu; wymagane powiązanie ręczne";

function changeText(change: Change) {
  if (change.change_type === "status") return `Status: ${status(typeof change.old_value === "string" ? change.old_value : null)} → ${status(typeof change.new_value === "string" ? change.new_value : null)}`;
  if (change.change_type === "price") {
    const oldPrice = change.old_value as { amount?: number | null; currency?: string | null } | null;
    const newPrice = change.new_value as { amount?: number | null; currency?: string | null } | null;
    return `Cena AHG36: ${oldPrice?.amount == null ? "pierwszy odczyt" : money(oldPrice.amount, oldPrice.currency ?? "PLN")} → ${money(newPrice?.amount, newPrice?.currency ?? "PLN")}`;
  }
  return `Ilość AHG36: ${change.old_value ?? "brak danych"} → ${change.new_value ?? "brak danych"}`;
}

export function AdminAhg36({ artworks, prices, onRefresh, onOpenArtwork }: { artworks: ReportArtwork[]; prices: ReportPrice[]; onRefresh: () => Promise<void>; onOpenArtwork: (id: string) => void }) {
  const supabase = createSupabaseBrowserClient();
  const [runs, setRuns] = useState<Run[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [states, setStates] = useState<ReportState[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [ignored, setIgnored] = useState<IgnoredProduct[]>([]);
  const [settings, setSettings] = useState<SyncSettings | null>(null);
  const [runAt, setRunAt] = useState("06:00");
  const [intervalDays, setIntervalDays] = useState(1);
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState("attention");
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    if (!supabase) return;
    const [runResult, sourceResult, stateResult, ignoredResult, settingsResult] = await Promise.all([
      supabase.from("ahg36_sync_runs").select("*").order("started_at", { ascending: false }).limit(50),
      supabase.from("artwork_external_sources").select("*").eq("source", "ahg36"),
      supabase.from("artwork_external_source_state").select("external_source_id,external_status,external_price,external_currency,external_quantity"),
      supabase.from("ahg36_ignored_products").select("*").eq("source", "ahg36").order("created_at", { ascending: false }),
      supabase.from("ahg36_sync_settings").select("*").eq("id", true).single(),
    ]);
    const error = runResult.error ?? sourceResult.error ?? stateResult.error ?? ignoredResult.error ?? settingsResult.error;
    if (error) { setMessage(error.message); return; }
    const loadedRuns = (runResult.data ?? []) as unknown as Run[];
    const loadedSettings = settingsResult.data as unknown as SyncSettings | null;
    setRuns(loadedRuns);
    setSources((sourceResult.data ?? []) as unknown as Source[]);
    setStates((stateResult.data ?? []) as unknown as ReportState[]);
    setIgnored((ignoredResult.data ?? []) as unknown as IgnoredProduct[]);
    setSettings(loadedSettings);
    if (loadedSettings) setRunAt(loadedSettings.run_at.slice(0, 5));
    if (loadedSettings) setIntervalDays(loadedSettings.interval_days ?? 1);
    setSelected((current) => current || loadedRuns[0]?.id || "");
  }, [supabase]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    if (!supabase || !selected) return;
    let active = true;
    void supabase.from("artwork_availability_history").select("*").eq("sync_run_id", selected).then(({ data, error }) => {
      if (active) { setChanges((data ?? []) as unknown as Change[]); if (error) setMessage(error.message); }
    });
    return () => { active = false; };
  }, [supabase, selected]);
  async function sync() {
    if (!supabase) return;
    setBusy(true); setMessage("Pobieranie danych może potrwać kilka minut.");
    const result = await supabase.functions.invoke("ahg36-sync", { body: {} });
    setMessage(result.error ? `Synchronizacja nie powiodła się: ${result.error.message}` : "Synchronizacja zakończona. Sprawdź raport.");
    setSelected("");
    await Promise.all([load(), onRefresh()]); setBusy(false);
  }
  async function refresh() {
    setBusy(true);
    await Promise.all([load(), onRefresh()]);
    setBusy(false);
  }
  async function toggle(source: ReportSource) {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.from("artwork_external_sources").update({ sync_enabled: !source.sync_enabled }).eq("id", source.id);
    setMessage(error?.message ?? "Ustawienie zapisano.");
    await load(); setBusy(false);
  }
  async function link(product: ReportReview["product"]) {
    if (!supabase || !choice[product.id]) return;
    setBusy(true);
    const { error } = await supabase.from("artwork_external_sources").insert({ artwork_id: choice[product.id], source: "ahg36", external_product_id: product.id, external_url: product.url });
    if (error) setMessage(error.message);
    else {
      await supabase.from("ahg36_ignored_products").delete().eq("source", "ahg36").eq("external_product_id", product.id);
      setMessage("Powiązanie zapisano. Zostanie użyte podczas kolejnej synchronizacji.");
    }
    await load(); setBusy(false);
  }
  async function ignore(product: ReportReview["product"], reason: string) {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.from("ahg36_ignored_products").upsert({
      source: "ahg36", external_product_id: product.id, external_url: product.url,
      product_title: product.title, reason,
    }, { onConflict: "source,external_product_id" });
    setMessage(error?.message ?? "Produkt ignorowany. Nie będzie pojawiał się w kolejce dopasowań.");
    await load(); setBusy(false);
  }
  async function restore(item: IgnoredProduct) {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.from("ahg36_ignored_products").delete().eq("id", item.id);
    setMessage(error?.message ?? "Produkt przywrócony do kolejki dopasowań.");
    await load(); setBusy(false);
  }
  async function saveAutomation(enabled: boolean, time = runAt, interval = intervalDays) {
    if (!supabase || !settings || !/^\d{2}:\d{2}$/.test(time) || ![1, 3, 5].includes(interval)) return;
    setBusy(true);
    const { error } = await supabase.from("ahg36_sync_settings").update({
      automation_enabled: enabled, run_at: `${time}:00`, interval_days: interval, updated_at: new Date().toISOString(),
    }).eq("id", true);
    setMessage(error?.message ?? enabled ? `Automat włączony: co ${interval} ${interval === 1 ? "dzień" : "dni"} o ${time} (${settings.timezone}).` : "Automat wyłączony. Synchronizacja ręczna nadal działa.");
    await load(); setBusy(false);
  }

  const run = runs.find((item) => item.id === selected);
  const report = run?.report_data as Report | undefined;
  const ignoredIds = useMemo(() => ignored.map((item) => item.external_product_id), [ignored]);
  const activeReviewCount = (report?.review ?? []).filter((item) => !ignoredIds.includes(item.product.id)).length;
  const rows = useMemo(() => buildAhg36Rows(artworks, prices, sources, states, changes, report?.review ?? [], report?.missing ?? [], run?.started_at, ignoredIds), [artworks, prices, sources, states, changes, report, run?.started_at, ignoredIds]);
  const visible = useMemo(() => filterAhg36Rows(rows, filter, query), [rows, filter, query]);
  const sortedArtworks = useMemo(() => [...artworks].sort((a, b) => (a.title ?? a.id).localeCompare(b.title ?? b.id, "pl", { sensitivity: "base", numeric: true })), [artworks]);
  const lastSuccess = runs.find((item) => item.status === "success");

  return <section className="admin-form admin-editor ahg-report">
    <div className="admin-section-title"><h2>Synchronizacja AHG36</h2><div className="admin-form-actions"><button type="button" className="admin-button" disabled={busy} onClick={() => void refresh()}>Odśwież dane</button><button type="button" className="button" disabled={busy} onClick={() => void sync()}>Uruchom synchronizację</button></div></div>
    <p className="admin-help">Ostatni status: {runs[0]?.status ?? "brak"}. Ostatnia pełna synchronizacja: {lastSuccess?.finished_at ? new Date(lastSuccess.finished_at).toLocaleString("pl-PL") : "brak"}.</p>
    <div className="ahg-automation">
      <label className="admin-check"><input type="checkbox" checked={settings?.automation_enabled ?? false} disabled={busy || !settings} onChange={(event) => void saveAutomation(event.target.checked, runAt, intervalDays)} /> Automatyczna synchronizacja</label>
      <label className="admin-field">Godzina<input type="time" step="3600" value={runAt} disabled={busy || !settings} onChange={(event) => setRunAt(event.target.value)} /></label>
      <label className="admin-field">Częstotliwość
        <select value={intervalDays} disabled={busy || !settings} onChange={(event) => setIntervalDays(Number(event.target.value))}>
          <option value={1}>Co 1 dzień</option>
          <option value={3}>Co 3 dni</option>
          <option value={5}>Co 5 dni</option>
        </select>
      </label>
      <button type="button" className="admin-button" disabled={busy || !settings || !runAt} onClick={() => void saveAutomation(settings?.automation_enabled ?? false, runAt, intervalDays)}>Zapisz ustawienia</button>
      <p className="admin-help">Status: {settings?.automation_enabled ? "włączony" : "wyłączony"}. Ostatnia synchronizacja: {settings?.last_sync_at ? new Date(settings.last_sync_at).toLocaleString("pl-PL") : "brak danych"}. Harmonogram korzysta z zadania <code>ahg36-daily-sync</code> i strefy {settings?.timezone ?? "Europe/Warsaw"}; panel kontroluje interwał i godzinę.</p>
    </div>
    <details className="admin-help"><summary>Legenda raportu</summary>
      <p><strong>partial</strong> — synchronizacja zakończona, ale niektóre pozycje wymagają sprawdzenia; <strong>success</strong> — bez pozycji do weryfikacji; <strong>failed</strong> — błąd.</p>
      <p>Zmiana dotyczy wybranego raportu. Kolumny Cortez i AHG36 pokazują obecny stan bazy i ostatni odczyt, nie historyczną migawkę. Brak powiązania nie oznacza, że obraz jest nieobecny w galerii.</p>
      <p>AHG36 przechowuje ostatnią znaną cenę osobno; różnice nie zmieniają cen Corteza. Pierwszy odczyt ceny nie jest zmianą wcześniejszej ceny.</p>
      <p>Ignorowanie dotyczy produktów bez bezpiecznego dopasowania. Ignorowane pozycje można przywrócić z listy pod raportem.</p>
    </details>
    {message && <p role="status">{message}</p>}
    {runs.length > 0 && <div className="ahg-report-filters">
      <label className="admin-field">Raport<select value={selected} onChange={(event) => { setChanges([]); setSelected(event.target.value); }}>
        {runs.map((item) => <option key={item.id} value={item.id}>{new Date(item.started_at).toLocaleString("pl-PL")} — {item.status}</option>)}
      </select></label>
      <label className="admin-field">Pokaż<select value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="attention">Zmiany i braki</option><option value="changes">Zmiany w raporcie</option><option value="missing">Braki</option>
        <option value="prices">Różnice cen</option><option value="review">Do sprawdzenia</option><option value="all">Wszystkie</option>
      </select></label>
      <label className="admin-field">Szukaj dzieła lub ID<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nazwa lub ID AHG36" /></label>
    </div>}
    {run && <>
      <p className="admin-help">Znaleziono: {run.found_count} ({report?.offer_count ?? "–"} oferta, {report?.archive_count ?? "–"} archiwum); dopasowano: {report?.matched_count ?? 0}; ignorowane: {report?.ignored_count ?? ignored.length}; zmiany statusu: {run.updated_count}; brakujące: {run.missing_count}; do sprawdzenia: {activeReviewCount}. Wyświetlono: {visible.length}.</p>
      {run.error_message && <p className="admin-error">{run.error_message}</p>}{report?.limitation && <p className="admin-help">{report.limitation}</p>}
      <div className="ahg-report-scroll">
        <table className="ahg-report-table">
          <caption className="sr-only">Porównanie dzieł Corteza i AHG36; zmiany i braki są na początku.</caption>
          <thead><tr><th scope="col">Dzieło</th><th scope="col">Cortez — obecnie</th><th scope="col">AHG36 — ostatni odczyt</th><th scope="col">Raport i działania</th></tr></thead>
          <tbody>{visible.map((row) => {
            const review = row.review;
            const source = row.source;
            const reviewSource = review ? sources.find((item) => item.external_product_id === review.product.id) : undefined;
            return <tr key={row.id} className={row.changed || row.needsReview || row.missing || row.priceDiff ? "ahg-report-attention" : ""}>
              <th scope="row">{row.artwork ? <button type="button" className="ahg-report-title" onClick={() => onOpenArtwork(row.artwork!.id)}>{row.artwork.title ?? row.artwork.id}</button> : review?.product.title}
                {source?.external_product_id && <small>ID AHG36: {source.external_product_id}</small>}
                {review && <small>ID AHG36: {review.product.id} · {review.product.size ?? "brak wymiarów"}</small>}
              </th>
              <td>{row.artwork ? <><strong>{status(row.artwork.availability)}</strong><small>Cena PLN: {money(row.price)}</small></> : "Brak bezpiecznego dopasowania"}</td>
              <td>{review ? <><strong>{status(review.product.status)}</strong><small>Cena: {money(review.product.price, review.product.currency ?? "PLN")}</small><a href={review.product.url} target="_blank" rel="noreferrer">Produkt AHG36</a></>
                : source ? <><strong>{status(row.state?.external_status)}</strong><small>Ostatnia znana cena: {money(row.state?.external_price, row.state?.external_currency ?? "PLN")}</small>{source.external_url && <a href={source.external_url} target="_blank" rel="noreferrer">Produkt AHG36</a>}</>
                  : "Brak powiązania"}</td>
              <td>
                <strong>{row.reasons.length ? row.reasons.join(" · ") : "Bez zmian"}</strong>
                {row.changes.map((change) => <small key={change.id}>{changeText(change as Change)}</small>)}
                {review && <><small>{review.reason}</small>{reviewSource ? <small>Produkt jest już powiązany — sprawdź konflikt.</small> : <div className="ahg-report-link">
                  <label className="admin-field">Powiąż z dziełem<select value={choice[review.product.id] ?? ""} onChange={(event) => setChoice({ ...choice, [review.product.id]: event.target.value })}>
                    <option value="">Wybierz dzieło</option>{sortedArtworks.map((item) => <option key={item.id} value={item.id} disabled={sources.some((entry) => entry.artwork_id === item.id)}>{item.title ?? item.id}{sources.some((entry) => entry.artwork_id === item.id) ? " — powiązane" : ""}</option>)}
                  </select></label><button type="button" className="admin-button" disabled={busy || !choice[review.product.id]} onClick={() => void link(review.product)}>Powiąż</button>
                </div>}</>}
                {review && !reviewSource && canIgnoreReview(review.reason) && <button type="button" className="admin-button" disabled={busy} onClick={() => void ignore(review.product, review.reason)}>Ignoruj</button>}
                {source && <button type="button" className="admin-button" disabled={busy} onClick={() => void toggle(source)}>{source.sync_enabled ? "Wyłącz synchronizację" : "Włącz synchronizację"}</button>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {!visible.length && <p className="admin-help">Brak pozycji pasujących do filtrów.</p>}
      {ignored.length > 0 && <details className="ahg-ignored"><summary>Ignorowane produkty ({ignored.length})</summary>
        <div className="admin-list">{ignored.map((item) => <article className="admin-row" key={item.id}>
          <div><strong>{item.product_title || `AHG36 #${item.external_product_id}`}</strong><small>ID {item.external_product_id} · {item.reason} · {new Date(item.created_at).toLocaleDateString("pl-PL")}</small></div>
          <button type="button" className="admin-button" disabled={busy} onClick={() => void restore(item)}>Przywróć</button>
        </article>)}</div>
      </details>}
    </>}
  </section>;
}
