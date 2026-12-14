"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type AnalyticsSummary = {
  sessions: number;
  pageviews: number;
  artwork_views: number;
  buy_opens: number;
  reservation_submits: number;
  reservation_successes: number;
  language_changes: number;
  currency_changes: number;
  daily: { day: string; sessions: number; pageviews: number }[];
  top_pages: { path: string | null; views: number; sessions: number }[];
  top_artworks: { slug: string; views: number; view_sessions: number; buys: number; buy_sessions: number; reservations: number }[];
  top_clicks: { key: string; clicks: number; sessions: number }[];
  languages: { value: string; events: number; sessions: number }[];
  currencies: { value: string; events: number; sessions: number }[];
  devices: { value: string; events: number; sessions: number }[];
  sources: { value: string; events: number; sessions: number }[];
  top_rooms: { slug: string; opens: number; sessions: number }[];
  top_views: { slug: string; opens: number; sessions: number }[];
  scroll_stats: { path: string; at_25: number; at_50: number; at_75: number; at_90: number }[];
  engagement_pages: { path: string; total_ms: number; sessions: number }[];
  funnel: { key: string; label: string; sessions: number }[];
  catalog_to_buy: { count: number; median_ms: number | null; p90_ms: number | null };
  engagement: { total_ms: number; sessions: number };
};

type RecentEvent = {
  event_id: string;
  event_name: string;
  received_at: string;
  path: string | null;
  session_key: string;
  element_key: string | null;
  artwork_slug: string | null;
};

type Filters = {
  from: string;
  to: string;
  language: string;
  currency: string;
  device: string;
  source: string;
};

const emptySummary: AnalyticsSummary = {
  sessions: 0,
  pageviews: 0,
  artwork_views: 0,
  buy_opens: 0,
  reservation_submits: 0,
  reservation_successes: 0,
  language_changes: 0,
  currency_changes: 0,
  daily: [],
  top_pages: [],
  top_artworks: [],
  top_clicks: [],
  languages: [],
  currencies: [],
  devices: [],
  sources: [],
  top_rooms: [],
  top_views: [],
  scroll_stats: [],
  engagement_pages: [],
  funnel: [],
  catalog_to_buy: { count: 0, median_ms: null, p90_ms: null },
  engagement: { total_ms: 0, sessions: 0 },
};

const RECENT_PAGE_SIZES = [20, 50, 100] as const;

function dateRange(filters: Filters) {
  const fromIso = new Date(`${filters.from}T00:00:00`).toISOString();
  const toIso = new Date(`${filters.to}T23:59:59.999`).toISOString();
  return { fromIso, toIso, valid: new Date(toIso) > new Date(fromIso) };
}

const eventLabels: Record<string, string> = {
  page_view: "Odsłona",
  catalog_view: "Katalog",
  artwork_view: "Dzieło",
  buy_open: "Kup — otwarcie",
  reservation_submit: "Rezerwacja — wysłanie",
  reservation_success: "Rezerwacja — sukces",
  reservation_error: "Rezerwacja — błąd",
  buy_cancel: "Kup — anulowanie",
  inquiry_open: "Zapytanie — otwarcie",
  inquiry_submit: "Zapytanie — wysłanie",
  language_change: "Zmiana języka",
  currency_change: "Zmiana waluty",
  filter_change: "Zmiana filtra",
  room_open: "Sala",
  view_open: "Widok",
  artwork_zoom: "Powiększenie dzieła",
  scroll_depth: "Głębokość przewijania",
  engagement_time: "Czas zaangażowania",
  outbound_click: "Link zewnętrzny",
  select_content: "Kliknięcie UI",
};

function dateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

function todayInput() {
  return dateInput(new Date());
}

function defaultFromInput() {
  return dateInput(new Date(Date.now() - 29 * 86_400_000));
}

function formatDuration(ms: number | null) {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  return `${(ms / 3_600_000).toFixed(1)} h`;
}

function asSummary(value: unknown): AnalyticsSummary {
  if (!value || typeof value !== "object") return emptySummary;
  const data = value as Partial<AnalyticsSummary>;
  return {
    ...emptySummary,
    ...data,
    daily: Array.isArray(data.daily) ? data.daily : [],
    top_pages: Array.isArray(data.top_pages) ? data.top_pages : [],
    top_artworks: Array.isArray(data.top_artworks) ? data.top_artworks : [],
    top_clicks: Array.isArray(data.top_clicks) ? data.top_clicks : [],
    languages: Array.isArray(data.languages) ? data.languages : [],
    currencies: Array.isArray(data.currencies) ? data.currencies : [],
    devices: Array.isArray(data.devices) ? data.devices : [],
    sources: Array.isArray(data.sources) ? data.sources : [],
    top_rooms: Array.isArray(data.top_rooms) ? data.top_rooms : [],
    top_views: Array.isArray(data.top_views) ? data.top_views : [],
    scroll_stats: Array.isArray(data.scroll_stats) ? data.scroll_stats : [],
    engagement_pages: Array.isArray(data.engagement_pages) ? data.engagement_pages : [],
    funnel: Array.isArray(data.funnel) ? data.funnel : [],
    catalog_to_buy: data.catalog_to_buy ?? emptySummary.catalog_to_buy,
    engagement: data.engagement ?? emptySummary.engagement,
  };
}

function delta(current: number, previous: number) {
  if (!previous) return current ? "nowe" : "—";
  const percent = Math.round(((current - previous) / previous) * 100);
  return `${percent >= 0 ? "+" : ""}${percent}%`;
}

export function AdminAnalytics() {
  const supabase = createSupabaseBrowserClient();
  const [draft, setDraft] = useState<Filters>({ from: defaultFromInput(), to: todayInput(), language: "", currency: "", device: "", source: "" });
  const [applied, setApplied] = useState<Filters>(draft);
  const [summary, setSummary] = useState<AnalyticsSummary>(emptySummary);
  const [previous, setPrevious] = useState<AnalyticsSummary>(emptySummary);
  const [recent, setRecent] = useState<RecentEvent[]>([]);
  const [recentPage, setRecentPage] = useState(0);
  const [recentPageSize, setRecentPageSize] = useState<number>(RECENT_PAGE_SIZES[0]);
  const [recentTotal, setRecentTotal] = useState(0);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentMessage, setRecentMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) {
      setMessage("Brak konfiguracji Supabase.");
      setLoading(false);
      return;
    }
    setLoading(true);
    const { fromIso, toIso, valid } = dateRange(applied);
    if (!valid) {
      setMessage("Data „do” musi być późniejsza niż data „od”.");
      setLoading(false);
      return;
    }
    const range = new Date(toIso).getTime() - new Date(fromIso).getTime();
    const previousTo = fromIso;
    const previousFrom = new Date(new Date(fromIso).getTime() - range).toISOString();
    const params = {
      p_language: applied.language || null,
      p_currency: applied.currency || null,
      p_device: applied.device || null,
      p_source: applied.source || null,
    };
    const [currentResult, previousResult] = await Promise.all([
      supabase.rpc("analytics_summary", { p_from: fromIso, p_to: toIso, ...params }),
      supabase.rpc("analytics_summary", { p_from: previousFrom, p_to: previousTo, ...params }),
    ]);
    const error = currentResult.error ?? previousResult.error;
    if (error) {
      setMessage(error.message);
      setSummary(emptySummary);
      setPrevious(emptySummary);
    } else {
      setSummary(asSummary(currentResult.data));
      setPrevious(asSummary(previousResult.data));
      setMessage("");
    }
    setLoading(false);
  }, [applied, supabase]);

  const loadRecent = useCallback(async () => {
    if (!supabase) {
      setRecentMessage("Brak konfiguracji Supabase.");
      setRecentLoading(false);
      return;
    }
    const { fromIso, toIso, valid } = dateRange(applied);
    if (!valid) {
      setRecentMessage("Data „do” musi być późniejsza niż data „od”.");
      setRecent([]);
      setRecentTotal(0);
      setRecentLoading(false);
      return;
    }

    setRecentLoading(true);
    let query = supabase
      .from("analytics_events")
      .select("event_id,event_name,received_at,path,session_key,element_key,props", { count: "exact" })
      .gte("received_at", fromIso)
      .lt("received_at", toIso)
      .eq("is_test", false);
    if (applied.language) query = query.eq("language", applied.language);
    if (applied.currency) query = query.eq("currency", applied.currency);
    if (applied.device) query = query.eq("device_type", applied.device);
    if (applied.source) query = query.eq("referrer_host", applied.source);

    const offset = recentPage * recentPageSize;
    const { data, error, count } = await query
      .order("received_at", { ascending: false })
      .range(offset, offset + recentPageSize - 1);

    if (error) {
      setRecentMessage(error.message);
      setRecent([]);
      setRecentTotal(0);
    } else {
      setRecent((data ?? []).map((row) => {
        const props = (row.props ?? {}) as Record<string, unknown>;
        return {
          event_id: String(row.event_id),
          event_name: String(row.event_name),
          received_at: String(row.received_at),
          path: typeof row.path === "string" ? row.path : null,
          session_key: String(row.session_key),
          element_key: typeof row.element_key === "string" ? row.element_key : null,
          artwork_slug: typeof props.artwork_slug === "string" ? props.artwork_slug : null,
        };
      }));
      setRecentTotal(count ?? 0);
      setRecentMessage("");
    }
    setRecentLoading(false);
  }, [applied, recentPage, recentPageSize, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRecent(), 0);
    return () => window.clearTimeout(timer);
  }, [loadRecent]);

  const recentPageCount = Math.max(1, Math.ceil(recentTotal / recentPageSize));

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied({ ...draft });
    setRecentPage(0);
  }

  function quickRange(days: number) {
    const to = todayInput();
    const from = dateInput(new Date(Date.now() - (days - 1) * 86_400_000));
    const next = { ...draft, from, to };
    setDraft(next);
    setApplied(next);
    setRecentPage(0);
  }

  function resetFilters() {
    const next = { from: defaultFromInput(), to: todayInput(), language: "", currency: "", device: "", source: "" };
    setDraft(next);
    setApplied(next);
    setRecentPage(0);
  }

  const filterOptions = useMemo(() => ({
    languages: summary.languages.map((item) => item.value),
    currencies: summary.currencies.map((item) => item.value),
    devices: summary.devices.map((item) => item.value),
    sources: summary.sources.map((item) => item.value).filter((value) => value !== "(bezpośrednie)"),
  }), [summary]);

  function exportCsv() {
    const rows: (string | number)[][] = [
      ["Metryka", "Wartość"],
      ["Okres", `${applied.from} — ${applied.to}`],
      ["Język", applied.language || "wszystkie"],
      ["Waluta", applied.currency || "wszystkie"],
      ["Urządzenie", applied.device || "wszystkie"],
      ["Źródło", applied.source || "wszystkie"],
      ["Sesje", summary.sessions],
      ["Odsłony", summary.pageviews],
      ["Wyświetlenia dzieł", summary.artwork_views],
      ["Otwarcia Kup", summary.buy_opens],
      ["Wysłane rezerwacje", summary.reservation_submits],
      ["Potwierdzone rezerwacje", summary.reservation_successes],
      ["Zmiany języka", summary.language_changes],
      ["Zmiany waluty", summary.currency_changes],
      ["Katalog → Kup — mediana", formatDuration(summary.catalog_to_buy.median_ms)],
      ["Katalog → Kup — p90", formatDuration(summary.catalog_to_buy.p90_ms)],
      ["Zaangażowanie — łącznie", formatDuration(summary.engagement.total_ms)],
      ["Zaangażowanie — sesje", summary.engagement.sessions],
      [],
      ["Dzień", "Sesje", "Odsłony"],
      ...summary.daily.map((item) => [item.day, item.sessions, item.pageviews] as (string | number)[]),
      [],
      ["Lejek", "Sesje"],
      ...summary.funnel.map((step) => [step.label, step.sessions] as (string | number)[]),
      [],
      ["Dzieło", "Wyświetlenia", "Kup", "Rezerwacje", "View → Buy"],
      ...summary.top_artworks.map((item) => {
        const conversion = item.view_sessions ? Math.min(100, Math.round((item.buy_sessions / item.view_sessions) * 100)) : null;
        return [item.slug, item.views, item.buys, item.reservations, conversion == null ? "—" : `${conversion}%`] as (string | number)[];
      }),
      [],
      ["Strona", "Odsłony", "Sesje"],
      ...summary.top_pages.map((item) => [item.path ?? "(brak)", item.views, item.sessions] as (string | number)[]),
      [],
      ["Kliknięcie UI", "Kliknięcia", "Sesje"],
      ...summary.top_clicks.map((item) => [item.key, item.clicks, item.sessions] as (string | number)[]),
      [],
      ["Język", "Zdarzenia", "Sesje"],
      ...summary.languages.map((item) => [item.value, item.events, item.sessions] as (string | number)[]),
      [],
      ["Waluta", "Zdarzenia", "Sesje"],
      ...summary.currencies.map((item) => [item.value, item.events, item.sessions] as (string | number)[]),
      [],
      ["Urządzenie", "Zdarzenia", "Sesje"],
      ...summary.devices.map((item) => [item.value, item.events, item.sessions] as (string | number)[]),
      [],
      ["Źródło", "Zdarzenia", "Sesje"],
      ...summary.sources.map((item) => [item.value, item.events, item.sessions] as (string | number)[]),
      [],
      ["Sala", "Otwarcia", "Sesje"],
      ...summary.top_rooms.map((item) => [item.slug, item.opens, item.sessions] as (string | number)[]),
      [],
      ["Widok", "Otwarcia", "Sesje"],
      ...summary.top_views.map((item) => [item.slug, item.opens, item.sessions] as (string | number)[]),
      [],
      ["Ścieżka", "Scroll 25%", "Scroll 50%", "Scroll 75%", "Scroll 90%"],
      ...summary.scroll_stats.map((item) => [item.path, item.at_25, item.at_50, item.at_75, item.at_90] as (string | number)[]),
      [],
      ["Ścieżka", "Zaangażowanie", "Sesje"],
      ...summary.engagement_pages.map((item) => [item.path, formatDuration(item.total_ms), item.sessions] as (string | number)[]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `analityka-${applied.from}-${applied.to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return <section className="admin-analytics">
    <div className="admin-section-title">
      <div>
        <h2>Analiza ruchu</h2>
        <p className="admin-help">Dane pierwszoosobowe z wybranego zakresu. Raporty są agregowane po stronie bazy.</p>
      </div>
      <div className="admin-form-actions">
        <button type="button" className="admin-button" onClick={() => quickRange(7)} disabled={loading}>7 dni</button>
        <button type="button" className="admin-button" onClick={() => quickRange(30)} disabled={loading}>30 dni</button>
        <button type="button" className="admin-button" onClick={() => quickRange(90)} disabled={loading}>90 dni</button>
        <button type="button" className="admin-button" onClick={() => void load()} disabled={loading}>{loading ? "Ładowanie…" : "Odśwież"}</button>
        <button type="button" className="admin-button" onClick={exportCsv} disabled={loading || !summary.sessions}>Eksport CSV</button>
      </div>
    </div>

    <form className="admin-form admin-inline-form analytics-filter-form" onSubmit={applyFilters}>
      <div className="admin-field-grid">
        <label className="admin-field">Od<input type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} /></label>
        <label className="admin-field">Do<input type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} /></label>
      </div>
      <div className="admin-field-grid">
        <label className="admin-field">Język
          <select value={draft.language} onChange={(event) => setDraft({ ...draft, language: event.target.value })}>
            <option value="">Wszystkie</option>
            {filterOptions.languages.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="admin-field">Waluta
          <select value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value })}>
            <option value="">Wszystkie</option>
            {filterOptions.currencies.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="admin-field">Urządzenie
          <select value={draft.device} onChange={(event) => setDraft({ ...draft, device: event.target.value })}>
            <option value="">Wszystkie</option>
            {filterOptions.devices.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="admin-field">Źródło (host)
          <input list="analytics-sources" value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })} placeholder="np. google.com" />
          <datalist id="analytics-sources">{filterOptions.sources.map((value) => <option key={value} value={value} />)}</datalist>
        </label>
      </div>
      <div className="admin-form-actions">
        <button className="button" disabled={loading}>Zastosuj filtry</button>
        <button type="button" className="admin-button" onClick={resetFilters} disabled={loading}>Wyczyść</button>
      </div>
    </form>

    {message ? <p className="admin-error">{message}</p> : null}
    {loading && !summary.sessions ? <p>Ładowanie danych analitycznych…</p> : null}

    {!loading || summary.sessions ? <>
      <div className="analytics-kpis">
        <Kpi label="Sesje" value={summary.sessions} previous={previous.sessions} />
        <Kpi label="Odsłony" value={summary.pageviews} previous={previous.pageviews} />
        <Kpi label="Wyświetlenia dzieł" value={summary.artwork_views} previous={previous.artwork_views} />
        <Kpi label="Otwarcia „Kup”" value={summary.buy_opens} previous={previous.buy_opens} />
        <Kpi label="Wysłane rezerwacje" value={summary.reservation_submits} previous={previous.reservation_submits} />
        <Kpi label="Potwierdzone rezerwacje" value={summary.reservation_successes} previous={previous.reservation_successes} />
        <Kpi label="Zmiany języka" value={summary.language_changes} previous={previous.language_changes} />
        <Kpi label="Zmiany waluty" value={summary.currency_changes} previous={previous.currency_changes} />
      </div>

      <div className="analytics-grid">
        <article className="analytics-card">
          <h3>Ruch dzienny</h3>
          <table className="analytics-table">
            <thead><tr><th>Dzień</th><th>Sesje</th><th>Odsłony</th></tr></thead>
            <tbody>{summary.daily.map((item) => <tr key={item.day}><td>{item.day}</td><td>{item.sessions}</td><td>{item.pageviews}</td></tr>)}{!summary.daily.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Lejek rezerwacji</h3>
          <p className="admin-help">Sesje, które przeszły etapy w podanej kolejności.</p>
          <table className="analytics-table">
            <thead><tr><th>Etap</th><th>Sesje</th><th>Konwersja</th></tr></thead>
            <tbody>{summary.funnel.map((step, index) => {
              const previousStep = index === 0 ? step.sessions : summary.funnel[index - 1].sessions;
              const conversion = previousStep ? Math.round((step.sessions / previousStep) * 100) : 0;
              return <tr key={step.key}><td>{step.label}</td><td>{step.sessions}</td><td>{index === 0 ? "—" : `${conversion}%`}</td></tr>;
            })}{!summary.funnel.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Katalog → „Kup”</h3>
          <p className="admin-help">Czas od pierwszego wejścia do katalogu w sesji do otwarcia formularza zakupu.</p>
          <div className="analytics-inline-metrics">
            <div><strong>{summary.catalog_to_buy.count}</strong><span>pomiarów</span></div>
            <div><strong>{formatDuration(summary.catalog_to_buy.median_ms)}</strong><span>mediana</span></div>
            <div><strong>{formatDuration(summary.catalog_to_buy.p90_ms)}</strong><span>p90</span></div>
          </div>
        </article>

        <article className="analytics-card">
          <h3>Aktywne zaangażowanie</h3>
          <p className="admin-help">Czas liczony tylko przy widocznej karcie i aktywności użytkownika.</p>
          <div className="analytics-inline-metrics">
            <div><strong>{formatDuration(summary.engagement.total_ms)}</strong><span>łącznie</span></div>
            <div><strong>{summary.engagement.sessions}</strong><span>sesji</span></div>
          </div>
        </article>

        <article className="analytics-card">
          <h3>Popularność dzieł</h3>
          <table className="analytics-table">
            <thead><tr><th>Dzieło</th><th>Wyświetlenia</th><th>Kup</th><th>Rezerwacje</th><th>View → Buy</th></tr></thead>
            <tbody>{summary.top_artworks.map((item) => {
              const conversion = item.view_sessions ? Math.min(100, Math.round((item.buy_sessions / item.view_sessions) * 100)) : null;
              return <tr key={item.slug}><td>{item.slug}</td><td>{item.views}</td><td>{item.buys}</td><td>{item.reservations}</td><td>{conversion == null ? "—" : `${conversion}%`}</td></tr>;
            })}{!summary.top_artworks.length && <tr><td colSpan={5}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Najpopularniejsze strony</h3>
          <table className="analytics-table">
            <thead><tr><th>Ścieżka</th><th>Odsłony</th><th>Sesje</th></tr></thead>
            <tbody>{summary.top_pages.map((item) => <tr key={item.path ?? "(brak)"}><td>{item.path ?? "(brak)"}</td><td>{item.views}</td><td>{item.sessions}</td></tr>)}{!summary.top_pages.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Najczęstsze kliknięcia UI</h3>
          <table className="analytics-table">
            <thead><tr><th>Element</th><th>Kliknięcia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.top_clicks.map((item) => <tr key={item.key}><td>{item.key}</td><td>{item.clicks}</td><td>{item.sessions}</td></tr>)}{!summary.top_clicks.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Języki</h3>
          <table className="analytics-table">
            <thead><tr><th>Język</th><th>Zdarzenia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.languages.map((item) => <tr key={item.value}><td>{item.value}</td><td>{item.events}</td><td>{item.sessions}</td></tr>)}{!summary.languages.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Waluty</h3>
          <table className="analytics-table">
            <thead><tr><th>Waluta</th><th>Zdarzenia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.currencies.map((item) => <tr key={item.value}><td>{item.value}</td><td>{item.events}</td><td>{item.sessions}</td></tr>)}{!summary.currencies.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Urządzenia</h3>
          <table className="analytics-table">
            <thead><tr><th>Typ</th><th>Zdarzenia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.devices.map((item) => <tr key={item.value}><td>{item.value}</td><td>{item.events}</td><td>{item.sessions}</td></tr>)}{!summary.devices.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Źródła ruchu</h3>
          <table className="analytics-table">
            <thead><tr><th>Host</th><th>Zdarzenia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.sources.map((item) => <tr key={item.value}><td>{item.value}</td><td>{item.events}</td><td>{item.sessions}</td></tr>)}{!summary.sources.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Sale galerii</h3>
          <table className="analytics-table">
            <thead><tr><th>Sala</th><th>Otwarcia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.top_rooms.map((item) => <tr key={item.slug}><td>{item.slug}</td><td>{item.opens}</td><td>{item.sessions}</td></tr>)}{!summary.top_rooms.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Widoki dzieł</h3>
          <table className="analytics-table">
            <thead><tr><th>Widok</th><th>Otwarcia</th><th>Sesje</th></tr></thead>
            <tbody>{summary.top_views.map((item) => <tr key={item.slug}><td>{item.slug}</td><td>{item.opens}</td><td>{item.sessions}</td></tr>)}{!summary.top_views.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Scroll depth</h3>
          <table className="analytics-table">
            <thead><tr><th>Ścieżka</th><th>25%</th><th>50%</th><th>75%</th><th>90%</th></tr></thead>
            <tbody>{summary.scroll_stats.map((item) => <tr key={item.path}><td>{item.path}</td><td>{item.at_25}</td><td>{item.at_50}</td><td>{item.at_75}</td><td>{item.at_90}</td></tr>)}{!summary.scroll_stats.length && <tr><td colSpan={5}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Zaangażowanie według stron</h3>
          <table className="analytics-table">
            <thead><tr><th>Ścieżka</th><th>Czas</th><th>Sesje</th></tr></thead>
            <tbody>{summary.engagement_pages.map((item) => <tr key={item.path}><td>{item.path}</td><td>{formatDuration(item.total_ms)}</td><td>{item.sessions}</td></tr>)}{!summary.engagement_pages.length && <tr><td colSpan={3}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>
      </div>

      <article className="analytics-card">
        <div className="analytics-card-heading">
          <h3>Ostatnie zdarzenia</h3>
          <span className="admin-help">Strona {recentPage + 1} z {recentPageCount} · {recentTotal.toLocaleString("pl-PL")} zdarzeń</span>
        </div>
        {recentMessage ? <p className="admin-error">{recentMessage}</p> : null}
        <div className="admin-table-scroll">
          <table className="analytics-table analytics-events-table">
            <thead><tr><th>Data</th><th>Zdarzenie</th><th>Ścieżka</th><th>Sesja</th><th>Dzieło</th></tr></thead>
            <tbody>{recent.map((event) => <tr key={event.event_id}>
              <td>{new Date(event.received_at).toLocaleString("pl-PL")}</td>
              <td>{eventLabels[event.event_name] ?? event.event_name}</td>
              <td>{event.path ?? "—"}</td>
              <td>{event.session_key.slice(0, 8)}</td>
              <td>{event.artwork_slug || "—"}</td>
            </tr>)}{!recent.length && <tr><td colSpan={5}>{recentLoading ? "Ładowanie…" : "Brak zdarzeń."}</td></tr>}</tbody>
          </table>
        </div>
        <div className="analytics-pagination">
          <label className="admin-field">Na stronie
            <select
              value={recentPageSize}
              onChange={(event) => {
                setRecentPageSize(Number(event.target.value));
                setRecentPage(0);
              }}
              disabled={recentLoading}
            >
              {RECENT_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <div className="analytics-pagination-nav">
            <button type="button" className="admin-button" onClick={() => setRecentPage((page) => Math.max(0, page - 1))} disabled={recentLoading || recentPage === 0}>Poprzednia</button>
            <button type="button" className="admin-button" onClick={() => setRecentPage((page) => Math.min(recentPageCount - 1, page + 1))} disabled={recentLoading || recentPage >= recentPageCount - 1}>Następna</button>
          </div>
        </div>
      </article>
    </> : null}
  </section>;
}

function Kpi({ label, value, previous }: { label: string; value: number; previous: number }) {
  return <article className="analytics-kpi">
    <strong>{value.toLocaleString("pl-PL")}</strong>
    <span>{label}</span>
    <small className={value >= previous ? "analytics-delta-up" : "analytics-delta-down"}>Zmiana: {delta(value, previous)}</small>
  </article>;
}
