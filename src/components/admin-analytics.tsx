"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  cleanSourceHosts,
  describeUiClick,
  languageLabel,
  normalizeSourceKey,
  pathLabel,
  trafficSourceDescription,
  trafficSourceLabel,
} from "@/lib/analytics-ui";

type SourceSummary = {
  value: string;
  hosts: string[];
  events: number;
  sessions: number;
};

type LanguageCurrencySummary = {
  language: string;
  currency: string;
  events: number;
  sessions: number;
};

type EntryPageSummary = {
  path: string;
  sessions: number;
  direct_sessions: number;
};

type TopClickSummary = {
  key: string;
  path: string | null;
  event_name: string | null;
  destination_host: string | null;
  clicks: number;
  sessions: number;
};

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
  top_clicks: TopClickSummary[];
  languages: { value: string; events: number; sessions: number }[];
  currencies: { value: string; events: number; sessions: number }[];
  language_currencies: LanguageCurrencySummary[];
  devices: { value: string; events: number; sessions: number }[];
  sources: SourceSummary[];
  entry_pages: EntryPageSummary[];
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

type FilterChoices = {
  languages: string[];
  currencies: string[];
  devices: string[];
  sources: string[];
};

type FunnelRow = {
  key: string;
  label: string;
  sessions: number;
  previousLabel: string | null;
  conversion: number | null;
  isBottleneck: boolean;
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
  language_currencies: [],
  devices: [],
  sources: [],
  entry_pages: [],
  top_rooms: [],
  top_views: [],
  scroll_stats: [],
  engagement_pages: [],
  funnel: [],
  catalog_to_buy: { count: 0, median_ms: null, p90_ms: null },
  engagement: { total_ms: 0, sessions: 0 },
};

const SECTION_PAGE_SIZE = 10;
const RECENT_PAGE_SIZE = 10;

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

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function normalizeSources(raw: unknown): SourceSummary[] {
  if (!Array.isArray(raw)) return [];
  const grouped = new Map<string, SourceSummary>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const rawValue = typeof record.value === "string" ? record.value : "";
    const rawHosts = Array.isArray(record.hosts)
      ? record.hosts.filter((host): host is string => typeof host === "string")
      : rawValue ? [rawValue] : [];
    const key = normalizeSourceKey(rawValue || rawHosts[0] || "");
    const hosts = cleanSourceHosts(rawHosts);
    const current = grouped.get(key);
    if (current) {
      current.events += asNumber(record.events);
      current.sessions += asNumber(record.sessions);
      current.hosts = Array.from(new Set([...current.hosts, ...hosts]));
    } else {
      grouped.set(key, {
        value: key,
        events: asNumber(record.events),
        sessions: asNumber(record.sessions),
        hosts,
      });
    }
  }
  return [...grouped.values()].sort((first, second) => second.sessions - first.sessions || second.events - first.events);
}

function normalizeTopClicks(raw: unknown): TopClickSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const key = typeof record.key === "string" ? record.key : "";
    if (!key) return [];
    return [{
      key,
      path: typeof record.path === "string" ? record.path : null,
      event_name: typeof record.event_name === "string" ? record.event_name : null,
      destination_host: typeof record.destination_host === "string" ? record.destination_host : null,
      clicks: asNumber(record.clicks),
      sessions: asNumber(record.sessions),
    }];
  });
}

function normalizeLanguageCurrencies(raw: unknown): LanguageCurrencySummary[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    return [{
      language: typeof record.language === "string" ? record.language : "(brak)",
      currency: typeof record.currency === "string" ? record.currency : "(brak)",
      events: asNumber(record.events),
      sessions: asNumber(record.sessions),
    }];
  });
}

function normalizeEntryPages(raw: unknown): EntryPageSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const path = typeof record.path === "string" ? record.path : "(brak)";
    return [{
      path,
      sessions: asNumber(record.sessions),
      direct_sessions: asNumber(record.direct_sessions),
    }];
  });
}

function asSummary(value: unknown): AnalyticsSummary {
  if (!value || typeof value !== "object") return emptySummary;
  const data = value as Partial<AnalyticsSummary> & Record<string, unknown>;
  return {
    ...emptySummary,
    sessions: asNumber(data.sessions),
    pageviews: asNumber(data.pageviews),
    artwork_views: asNumber(data.artwork_views),
    buy_opens: asNumber(data.buy_opens),
    reservation_submits: asNumber(data.reservation_submits),
    reservation_successes: asNumber(data.reservation_successes),
    language_changes: asNumber(data.language_changes),
    currency_changes: asNumber(data.currency_changes),
    daily: Array.isArray(data.daily) ? data.daily : [],
    top_pages: Array.isArray(data.top_pages) ? data.top_pages : [],
    top_artworks: Array.isArray(data.top_artworks) ? data.top_artworks : [],
    top_clicks: normalizeTopClicks(data.top_clicks),
    languages: Array.isArray(data.languages) ? data.languages : [],
    currencies: Array.isArray(data.currencies) ? data.currencies : [],
    language_currencies: normalizeLanguageCurrencies(data.language_currencies),
    devices: Array.isArray(data.devices) ? data.devices : [],
    sources: normalizeSources(data.sources),
    entry_pages: normalizeEntryPages(data.entry_pages),
    top_rooms: Array.isArray(data.top_rooms) ? data.top_rooms : [],
    top_views: Array.isArray(data.top_views) ? data.top_views : [],
    scroll_stats: Array.isArray(data.scroll_stats) ? data.scroll_stats : [],
    engagement_pages: Array.isArray(data.engagement_pages) ? data.engagement_pages : [],
    funnel: Array.isArray(data.funnel) ? data.funnel : [],
    catalog_to_buy: data.catalog_to_buy ?? emptySummary.catalog_to_buy,
    engagement: data.engagement ?? emptySummary.engagement,
  };
}

function mergeFilterChoices(previous: FilterChoices, summary: AnalyticsSummary): FilterChoices {
  const merge = (first: string[], second: string[]) => Array.from(new Set([...first, ...second.filter(Boolean)]));
  return {
    languages: merge(previous.languages, [
      ...summary.languages.map((item) => item.value),
      ...summary.language_currencies.map((item) => item.language).filter((value) => value !== "(brak)"),
    ]),
    currencies: merge(previous.currencies, [
      ...summary.currencies.map((item) => item.value),
      ...summary.language_currencies.map((item) => item.currency).filter((value) => value !== "(brak)"),
    ]),
    devices: merge(previous.devices, summary.devices.map((item) => item.value)),
    sources: merge(previous.sources, summary.sources.map((item) => item.value)),
  };
}

function buildFunnelRows(funnel: AnalyticsSummary["funnel"]): FunnelRow[] {
  const rows: FunnelRow[] = funnel.map((step, index) => {
    const previous = index > 0 ? funnel[index - 1] : null;
    const conversion = previous && previous.sessions > 0
      ? Math.round((step.sessions / previous.sessions) * 1000) / 10
      : null;
    return {
      key: step.key,
      label: step.label,
      sessions: step.sessions,
      previousLabel: previous?.label ?? null,
      conversion,
      isBottleneck: false,
    };
  });
  const candidates = rows.filter((row) => row.conversion != null);
  if (candidates.length) {
    const bottleneck = candidates.reduce((lowest, row) => (
      (row.conversion ?? 101) < (lowest.conversion ?? 101) ? row : lowest
    ), candidates[0]);
    bottleneck.isBottleneck = true;
  }
  return rows;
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
  const [filterChoices, setFilterChoices] = useState<FilterChoices>({ languages: [], currencies: [], devices: [], sources: [] });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [quickRangeDays, setQuickRangeDays] = useState<number | null>(30);
  const [recent, setRecent] = useState<RecentEvent[]>([]);
  const [recentPage, setRecentPage] = useState(0);
  const [recentTotal, setRecentTotal] = useState(0);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentMessage, setRecentMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const sourceHostsRef = useRef<Record<string, string[]>>({});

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
      const nextSummary = asSummary(currentResult.data);
      setSummary(nextSummary);
      setPrevious(asSummary(previousResult.data));
      setFilterChoices((current) => mergeFilterChoices(current, nextSummary));
      for (const source of nextSummary.sources) {
        sourceHostsRef.current[source.value] = source.hosts;
      }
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
    if (applied.source === "direct") {
      query = query.or("referrer_host.is.null,referrer_host.eq.cortez-malarz.pl,referrer_host.eq.www.cortez-malarz.pl");
    } else if (applied.source) {
      const hosts = sourceHostsRef.current[applied.source] ?? [];
      query = hosts.length ? query.in("referrer_host", hosts) : query.eq("referrer_host", applied.source);
    }

    const offset = recentPage * RECENT_PAGE_SIZE;
    const { data, error, count } = await query
      .order("received_at", { ascending: false })
      .range(offset, offset + RECENT_PAGE_SIZE - 1);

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
  }, [applied, recentPage, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRecent(), 0);
    return () => window.clearTimeout(timer);
  }, [loadRecent]);

  const recentPageCount = Math.max(1, Math.ceil(recentTotal / RECENT_PAGE_SIZE));
  const funnelRows = useMemo(() => buildFunnelRows(summary.funnel), [summary.funnel]);
  const insights = useMemo(() => {
    const items: { title: string; value: string; detail: string }[] = [];
    const topSource = summary.sources[0];
    if (topSource && topSource.sessions > 0) {
      const share = summary.sessions ? Math.round((topSource.sessions / summary.sessions) * 100) : 0;
      items.push({
        title: "Skąd przychodzi ruch",
        value: trafficSourceLabel(topSource.value),
        detail: topSource.value === "direct"
          ? `${topSource.sessions.toLocaleString("pl-PL")} sesji (${share}% całości). To wejścia bez zapisanego źródła: wpisany adres, zakładka, aplikacja lub przejście wewnętrzne.`
          : `${topSource.sessions.toLocaleString("pl-PL")} sesji (${share}% całości).`,
      });
    }
    const topEntry = summary.entry_pages[0];
    if (topEntry && topEntry.sessions > 0) {
      const directShare = Math.round((topEntry.direct_sessions / topEntry.sessions) * 100);
      items.push({
        title: "Najczęstsze wejście",
        value: pathLabel(topEntry.path),
        detail: `${topEntry.sessions.toLocaleString("pl-PL")} sesji zaczęło się na tej stronie, w tym ${directShare}% bezpośrednio.`,
      });
    }
    const topArtwork = summary.top_artworks[0];
    if (topArtwork && topArtwork.views > 0) {
      const conversion = topArtwork.view_sessions
        ? Math.min(100, Math.round((topArtwork.buy_sessions / topArtwork.view_sessions) * 100))
        : null;
      items.push({
        title: "Najczęściej wybierane dzieło",
        value: topArtwork.slug,
        detail: `${topArtwork.views.toLocaleString("pl-PL")} wyświetleń, ${topArtwork.buys.toLocaleString("pl-PL")} otwarć „Kup”, ${topArtwork.reservations.toLocaleString("pl-PL")} rezerwacji${conversion != null ? ` (View → Buy: ${conversion}%)` : ""}.`,
      });
    }
    const catalogSessions = summary.funnel[0]?.sessions ?? 0;
    const finalStep = summary.funnel[summary.funnel.length - 1];
    if (catalogSessions > 0 && finalStep) {
      const totalConversion = Math.round((finalStep.sessions / catalogSessions) * 1000) / 10;
      const bottleneck = funnelRows.find((row) => row.isBottleneck && row.conversion != null);
      items.push({
        title: "Przepływ katalog → rezerwacja",
        value: `${totalConversion}%`,
        detail: bottleneck
          ? `Największy spadek: ${bottleneck.previousLabel} → ${bottleneck.label} (${bottleneck.conversion}% sesji przechodzi dalej).`
          : "Brak wystarczających danych o kolejnych etapach przepływu.",
      });
    }
    return items;
  }, [funnelRows, summary]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const to = todayInput();
    const matchedQuickRange = [7, 30, 90].find((days) => {
      const from = dateInput(new Date(Date.now() - (days - 1) * 86_400_000));
      return draft.to === to && draft.from === from;
    }) ?? null;
    setQuickRangeDays(matchedQuickRange);
    setApplied({ ...draft });
    setRecentPage(0);
    setFiltersOpen(false);
  }

  function quickRange(days: number) {
    const to = todayInput();
    const from = dateInput(new Date(Date.now() - (days - 1) * 86_400_000));
    const next = { ...draft, from, to };
    setDraft(next);
    setApplied(next);
    setRecentPage(0);
    setQuickRangeDays(days);
  }

  function resetFilters() {
    const next = { from: defaultFromInput(), to: todayInput(), language: "", currency: "", device: "", source: "" };
    setDraft(next);
    setApplied(next);
    setRecentPage(0);
    setQuickRangeDays(30);
  }

  function exportCsv() {
    const rows: (string | number)[][] = [
      ["Metryka", "Wartość"],
      ["Okres", `${applied.from} — ${applied.to}`],
      ["Język", applied.language || "wszystkie"],
      ["Waluta", applied.currency || "wszystkie"],
      ["Urządzenie", applied.device || "wszystkie"],
      ["Źródło", applied.source ? trafficSourceLabel(applied.source) : "wszystkie"],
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
      ["Lejek", "Sesje", "Przejście"],
      ...funnelRows.map((row) => [row.label, row.sessions, row.conversion == null ? "—" : `${row.conversion}%`] as (string | number)[]),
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
      ["Strona wejścia", "Sesje", "Bezpośrednie"],
      ...summary.entry_pages.map((item) => [item.path, item.sessions, item.direct_sessions] as (string | number)[]),
      [],
      ["Kliknięcie UI", "Klucz techniczny", "Strona kliknięcia", "Kliknięcia", "Sesje"],
      ...summary.top_clicks.map((item) => [
        describeUiClick(item.key),
        item.key,
        item.path ?? "(brak)",
        item.clicks,
        item.sessions,
      ] as (string | number)[]),
      [],
      ["Język", "Waluta", "Zdarzenia", "Sesje"],
      ...summary.language_currencies.map((item) => [item.language, item.currency, item.events, item.sessions] as (string | number)[]),
      [],
      ["Urządzenie", "Zdarzenia", "Sesje"],
      ...summary.devices.map((item) => [item.value, item.events, item.sessions] as (string | number)[]),
      [],
      ["Źródło", "Klucz", "Domeny źródłowe", "Zdarzenia", "Sesje"],
      ...summary.sources.map((item) => [
        trafficSourceLabel(item.value),
        item.value,
        trafficSourceDescription(item.value, item.hosts),
        item.events,
        item.sessions,
      ] as (string | number)[]),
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

  const activeFilterCount = [draft.language, draft.currency, draft.device, draft.source].filter(Boolean).length;
  const tableResetKey = `${applied.from}|${applied.to}|${applied.language}|${applied.currency}|${applied.device}|${applied.source}`;

  return <section className="admin-analytics">
    <div className="admin-section-title">
      <div>
        <h2>Analiza ruchu</h2>
        <p className="admin-help">Dane pierwszoosobowe z wybranego zakresu. Raporty są agregowane po stronie bazy.</p>
      </div>
      <div className="admin-form-actions">
        <button type="button" className={`admin-button${quickRangeDays === 7 ? " is-active" : ""}`} aria-pressed={quickRangeDays === 7} onClick={() => quickRange(7)} disabled={loading}>7 dni</button>
        <button type="button" className={`admin-button${quickRangeDays === 30 ? " is-active" : ""}`} aria-pressed={quickRangeDays === 30} onClick={() => quickRange(30)} disabled={loading}>30 dni</button>
        <button type="button" className={`admin-button${quickRangeDays === 90 ? " is-active" : ""}`} aria-pressed={quickRangeDays === 90} onClick={() => quickRange(90)} disabled={loading}>90 dni</button>
        <button type="button" className={`admin-button${filtersOpen ? " is-active" : ""}`} onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} aria-controls="analytics-filters">{filtersOpen ? "Ukryj filtry" : "Filtry"}{activeFilterCount ? ` (${activeFilterCount})` : ""}</button>
        <button type="button" className="admin-button" onClick={() => void load()} disabled={loading}>{loading ? "Ładowanie…" : "Odśwież"}</button>
        <button type="button" className="admin-button" onClick={exportCsv} disabled={loading || !summary.sessions}>Eksport CSV</button>
      </div>
    </div>

    {filtersOpen ? (
      <form id="analytics-filters" className="admin-form admin-inline-form analytics-filter-form" onSubmit={applyFilters}>
        <div className="admin-field-grid">
          <label className="admin-field">Od<input type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} /></label>
          <label className="admin-field">Do<input type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} /></label>
        </div>
        <div className="admin-field-grid">
          <label className="admin-field">Język
            <select value={draft.language} onChange={(event) => setDraft({ ...draft, language: event.target.value })}>
              <option value="">Wszystkie</option>
              {filterChoices.languages.map((value) => <option key={value} value={value}>{languageLabel(value)} ({value})</option>)}
            </select>
          </label>
          <label className="admin-field">Waluta
            <select value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value })}>
              <option value="">Wszystkie</option>
              {filterChoices.currencies.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="admin-field">Urządzenie
            <select value={draft.device} onChange={(event) => setDraft({ ...draft, device: event.target.value })}>
              <option value="">Wszystkie</option>
              {filterChoices.devices.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="admin-field">Źródło ruchu
            <select value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })}>
              <option value="">Wszystkie</option>
              {filterChoices.sources.map((value) => <option key={value} value={value}>{trafficSourceLabel(value)}</option>)}
            </select>
          </label>
        </div>
        <div className="admin-form-actions">
          <button className="button" disabled={loading}>Zastosuj filtry</button>
          <button type="button" className="admin-button" onClick={resetFilters} disabled={loading}>Wyczyść</button>
        </div>
      </form>
    ) : null}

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

      {insights.length ? (
        <section className="analytics-insights" aria-label="Najważniejsze wnioski">
          {insights.map((insight) => (
            <article className="analytics-insight" key={insight.title}>
              <span>{insight.title}</span>
              <strong>{insight.value}</strong>
              <p>{insight.detail}</p>
            </article>
          ))}
        </section>
      ) : null}

      <div className="analytics-grid analytics-grid-3">
        <article className="analytics-card">
          <h3>Ruch dzienny</h3>
          <PaginatedTable key={tableResetKey}
            rows={summary.daily}
            rowKey={(item) => item.day}
            columns={[
              { header: "Dzień", cell: (item) => item.day },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
              { header: "Odsłony", cell: (item) => item.pageviews.toLocaleString("pl-PL") },
            ]}
          />
        </article>

        <article className="analytics-card">
          <h3>Aktywne zaangażowanie</h3>
          <p className="admin-help">Czas liczony tylko przy widocznej karcie i aktywności użytkownika.</p>
          <div className="analytics-inline-metrics is-two">
            <div><strong>{formatDuration(summary.engagement.total_ms)}</strong><span>łącznie</span></div>
            <div><strong>{summary.engagement.sessions.toLocaleString("pl-PL")}</strong><span>sesji</span></div>
          </div>
        </article>

        <article className="analytics-card">
          <h3>Urządzenia</h3>
          <PaginatedTable key={tableResetKey}
            rows={summary.devices}
            rowKey={(item) => item.value}
            columns={[
              { header: "Typ", cell: (item) => item.value },
              { header: "Zdarzenia", cell: (item) => item.events.toLocaleString("pl-PL") },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
            ]}
          />
        </article>
      </div>

      <div className="analytics-grid">
        <article className="analytics-card">
          <h3>Źródła ruchu</h3>
          <p className="admin-help">Techniczne domeny są łączone w jedno źródło (np. l.facebook.com, m.facebook.com i www.facebook.com to „Facebook”). „Bezpośrednie” to brak źródła: wpisany adres, zakładka, aplikacja albo przejście wewnętrzne cortez-malarz.pl.</p>
          <PaginatedTable key={tableResetKey}
            rows={summary.sources}
            rowKey={(item) => item.value}
            columns={[
              {
                header: "Źródło",
                cell: (item) => (
                  <>
                    <strong>{trafficSourceLabel(item.value)}</strong>
                    <small className="analytics-cell-note">{trafficSourceDescription(item.value, item.hosts)}</small>
                  </>
                ),
              },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
              { header: "Udział", cell: (item) => `${summary.sessions ? Math.round((item.sessions / summary.sessions) * 100) : 0}%` },
            ]}
          />
        </article>

        <article className="analytics-card">
          <h3>Strony wejścia</h3>
          <p className="admin-help">Pierwsza strona danej sesji. Pokazuje, gdzie ludzie zaczynają wizytę, i ile wejść jest bezpośrednich.</p>
          <PaginatedTable key={tableResetKey}
            rows={summary.entry_pages}
            rowKey={(item) => item.path}
            columns={[
              { header: "Strona", cell: (item) => pathLabel(item.path) },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
              {
                header: "Bezpośrednio",
                cell: (item) => (
                  <>
                    {item.direct_sessions.toLocaleString("pl-PL")} <small>({item.sessions ? Math.round((item.direct_sessions / item.sessions) * 100) : 0}%)</small>
                  </>
                ),
              },
            ]}
          />
        </article>

        <article className="analytics-card">
          <h3>Popularność dzieł</h3>
          <p className="admin-help">Najczęściej oglądane dzieła oraz ile z tych sesji otworzyło „Kup”.</p>
          <PaginatedTable key={tableResetKey}
            rows={summary.top_artworks}
            rowKey={(item) => item.slug}
            columns={[
              { header: "Dzieło", cell: (item) => <a href={`/dziela/${item.slug}`} target="_blank" rel="noreferrer">{item.slug}</a> },
              { header: "Wyświetlenia", cell: (item) => item.views.toLocaleString("pl-PL") },
              { header: "Kup", cell: (item) => item.buys.toLocaleString("pl-PL") },
              { header: "Rezerwacje", cell: (item) => item.reservations.toLocaleString("pl-PL") },
              {
                header: "View → Buy",
                cell: (item) => {
                  const conversion = item.view_sessions ? Math.min(100, Math.round((item.buy_sessions / item.view_sessions) * 100)) : null;
                  return conversion == null ? "—" : `${conversion}%`;
                },
              },
            ]}
          />
        </article>

        <article className="analytics-card">
          <h3>Lejek rezerwacji</h3>
          <p className="admin-help">Sesje, które przeszły etapy w podanej kolejności. Najniższy udział na przejściu oznacza wąskie gardło.</p>
          <table className="analytics-table">
            <thead><tr><th>Etap</th><th>Sesje</th><th>Przejście</th><th>Udział</th></tr></thead>
            <tbody>{funnelRows.map((row) => (
              <tr key={row.key} className={row.isBottleneck ? "analytics-bottleneck-row" : undefined}>
                <td>
                  {row.label}
                  {row.isBottleneck ? <small className="analytics-bottleneck-badge">wąskie gardło</small> : null}
                </td>
                <td>{row.sessions.toLocaleString("pl-PL")}</td>
                <td>{row.conversion == null ? "—" : `${row.conversion}%`}</td>
                <td>
                  <div className="analytics-flow-bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(0, Math.min(100, row.conversion ?? 100))}%` }} />
                  </div>
                </td>
              </tr>
            ))}{!funnelRows.length && <tr><td colSpan={4}>Brak danych.</td></tr>}</tbody>
          </table>
        </article>

        <article className="analytics-card">
          <h3>Najczęstsze kliknięcia UI</h3>
          <p className="admin-help">Kliknięcia elementów oznaczonych do analityki: przycisków, linków, kafli dzieł, menu i nawigacji sekcji. Kolumna „Gdzie” wskazuje stronę, na której kliknięto element.</p>
          <PaginatedTable key={tableResetKey}
            rows={summary.top_clicks}
            rowKey={(item, index) => `${item.key}-${item.path ?? ""}-${index}`}
            columns={[
              {
                header: "Co kliknięto",
                cell: (item) => (
                  <>
                    <strong>{describeUiClick(item.key)}</strong>
                    <small className="analytics-cell-note">{item.key}{item.destination_host ? ` → ${item.destination_host}` : ""}</small>
                  </>
                ),
              },
              { header: "Gdzie", cell: (item) => item.path ? pathLabel(item.path) : "—" },
              { header: "Kliknięcia", cell: (item) => item.clicks.toLocaleString("pl-PL") },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
            ]}
          />
        </article>

        <article className="analytics-card">
          <h3>Najpopularniejsze strony</h3>
          <PaginatedTable key={tableResetKey}
            rows={summary.top_pages}
            rowKey={(item) => item.path ?? "(brak)"}
            columns={[
              { header: "Ścieżka", cell: (item) => item.path ? pathLabel(item.path) : "(brak)" },
              { header: "Odsłony", cell: (item) => item.views.toLocaleString("pl-PL") },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
            ]}
          />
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
          <h3>Język i waluta</h3>
          <p className="admin-help">Jeden widok pokazuje, w jakim języku i z jaką walutą przeglądano stronę.</p>
          {summary.language_currencies.length ? (
            <PaginatedTable key={tableResetKey}
              rows={summary.language_currencies}
              rowKey={(item) => `${item.language}-${item.currency}`}
              columns={[
                {
                  header: "Język",
                  cell: (item) => (
                    <>
                      {languageLabel(item.language)} <small>({item.language})</small>
                    </>
                  ),
                },
                { header: "Waluta", cell: (item) => item.currency },
                { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
                { header: "Zdarzenia", cell: (item) => item.events.toLocaleString("pl-PL") },
                { header: "Udział", cell: (item) => `${summary.sessions ? Math.round((item.sessions / summary.sessions) * 100) : 0}%` },
              ]}
            />
          ) : summary.languages.length || summary.currencies.length ? (
            <div className="analytics-mini-tables">
              <table className="analytics-table">
                <thead><tr><th>Język</th><th>Sesje</th></tr></thead>
                <tbody>{summary.languages.map((item) => <tr key={item.value}><td>{languageLabel(item.value)}</td><td>{item.sessions.toLocaleString("pl-PL")}</td></tr>)}</tbody>
              </table>
              <table className="analytics-table">
                <thead><tr><th>Waluta</th><th>Sesje</th></tr></thead>
                <tbody>{summary.currencies.map((item) => <tr key={item.value}><td>{item.value}</td><td>{item.sessions.toLocaleString("pl-PL")}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <p>Brak danych.</p>}
        </article>

        <article className="analytics-card">
          <h3>Scroll depth</h3>
          <PaginatedTable key={tableResetKey}
            rows={summary.scroll_stats}
            rowKey={(item) => item.path}
            columns={[
              { header: "Ścieżka", cell: (item) => pathLabel(item.path) },
              { header: "25%", cell: (item) => item.at_25.toLocaleString("pl-PL") },
              { header: "50%", cell: (item) => item.at_50.toLocaleString("pl-PL") },
              { header: "75%", cell: (item) => item.at_75.toLocaleString("pl-PL") },
              { header: "90%", cell: (item) => item.at_90.toLocaleString("pl-PL") },
            ]}
          />
        </article>

        <article className="analytics-card">
          <h3>Zaangażowanie według stron</h3>
          <PaginatedTable key={tableResetKey}
            rows={summary.engagement_pages}
            rowKey={(item) => item.path}
            columns={[
              { header: "Ścieżka", cell: (item) => pathLabel(item.path) },
              { header: "Czas", cell: (item) => formatDuration(item.total_ms) },
              { header: "Sesje", cell: (item) => item.sessions.toLocaleString("pl-PL") },
            ]}
          />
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
            <thead><tr><th>Data</th><th>Zdarzenie</th><th>Element</th><th>Ścieżka</th><th>Sesja</th><th>Dzieło</th></tr></thead>
            <tbody>{recent.map((event) => <tr key={event.event_id}>
              <td>{new Date(event.received_at).toLocaleString("pl-PL")}</td>
              <td>{eventLabels[event.event_name] ?? event.event_name}</td>
              <td>{event.element_key ? describeUiClick(event.element_key) : "—"}</td>
              <td>{event.path ?? "—"}</td>
              <td>{event.session_key.slice(0, 8)}</td>
              <td>{event.artwork_slug || "—"}</td>
            </tr>)}{!recent.length && <tr><td colSpan={6}>{recentLoading ? "Ładowanie…" : "Brak zdarzeń."}</td></tr>}</tbody>
          </table>
        </div>
        <div className="analytics-pagination">
          <span className="admin-help">10 zdarzeń na stronę</span>
          <div className="analytics-pagination-nav">
            <button type="button" className="admin-button" onClick={() => setRecentPage((page) => Math.max(0, page - 1))} disabled={recentLoading || recentPage === 0}>Poprzednia</button>
            <button type="button" className="admin-button" onClick={() => setRecentPage((page) => Math.min(recentPageCount - 1, page + 1))} disabled={recentLoading || recentPage >= recentPageCount - 1}>Następna</button>
          </div>
        </div>
      </article>
    </> : null}
  </section>;
}

type TableColumn<T> = {
  header: string;
  cell: (row: T) => ReactNode;
};

function Pagination({ page, pageCount, total, onPageChange }: {
  page: number;
  pageCount: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="analytics-pagination analytics-section-pagination">
      <span className="admin-help">Strona {page + 1} z {pageCount} · {total.toLocaleString("pl-PL")} wierszy</span>
      <div className="analytics-pagination-nav">
        <button type="button" className="admin-button" onClick={() => onPageChange(Math.max(0, page - 1))} disabled={page === 0}>Poprzednia</button>
        <button type="button" className="admin-button" onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))} disabled={page >= pageCount - 1}>Następna</button>
      </div>
    </div>
  );
}

function PaginatedTable<T>({
  rows,
  columns,
  rowKey,
  rowClassName,
  emptyText = "Brak danych.",
}: {
  rows: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T, index: number) => string;
  rowClassName?: (row: T) => string | undefined;
  emptyText?: string;
}) {
  const [page, setPage] = useState(0);
  if (!rows.length) {
    return (
      <table className="analytics-table">
        <thead><tr>{columns.map((column) => <th key={column.header}>{column.header}</th>)}</tr></thead>
        <tbody><tr><td colSpan={columns.length}>{emptyText}</td></tr></tbody>
      </table>
    );
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / SECTION_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleRows = rows.slice(currentPage * SECTION_PAGE_SIZE, (currentPage + 1) * SECTION_PAGE_SIZE);
  return (
    <>
      <div className="admin-table-scroll">
        <table className="analytics-table">
          <thead><tr>{columns.map((column) => <th key={column.header}>{column.header}</th>)}</tr></thead>
          <tbody>
            {visibleRows.map((row, index) => (
              <tr key={rowKey(row, currentPage * SECTION_PAGE_SIZE + index)} className={rowClassName?.(row)}>
                {columns.map((column) => <td key={column.header}>{column.cell(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={currentPage} pageCount={pageCount} total={rows.length} onPageChange={setPage} />
    </>
  );
}

function Kpi({ label, value, previous }: { label: string; value: number; previous: number }) {
  return <article className="analytics-kpi">
    <strong>{value.toLocaleString("pl-PL")}</strong>
    <span>{label}</span>
    {previous > 0 ? (
      <small className={value >= previous ? "analytics-delta-up" : "analytics-delta-down"}>Zmiana: {delta(value, previous)}</small>
    ) : null}
  </article>;
}
