"use client";

import { stripLocalePrefix } from "@/lib/locale-routing";
import { trackGa4Event } from "@/lib/ga4";

export type AnalyticsEventName =
  | "page_view"
  | "catalog_view"
  | "artwork_view"
  | "buy_open"
  | "reservation_submit"
  | "reservation_success"
  | "reservation_error"
  | "buy_cancel"
  | "inquiry_open"
  | "inquiry_submit"
  | "language_change"
  | "currency_change"
  | "filter_change"
  | "room_open"
  | "view_open"
  | "artwork_zoom"
  | "scroll_depth"
  | "engagement_time"
  | "outbound_click"
  | "select_content";

export type AnalyticsProps = Record<string, string | number | boolean | null>;

type AnalyticsContext = {
  language: string;
  currency: string;
  path: string;
  route: string;
  pageStartedAt: number;
  referrerHost: string;
};

type QueuedEvent = {
  eventId: string;
  name: AnalyticsEventName;
  occurredAt: string;
  path: string;
  route: string;
  pageTitle: string;
  referrerHost: string;
  language: string;
  currency: string;
  targetPath: string | null;
  elementKey: string | null;
  elementTag: string | null;
  viewportWidth: number;
  viewportHeight: number;
  durationMs: number;
  props: AnalyticsProps;
};

const analyticsSetting = process.env.NEXT_PUBLIC_ANALYTICS_ENABLED;
const enabled = analyticsSetting !== "false" && (analyticsSetting === "true" || process.env.NODE_ENV === "production");
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const sessionStorageKey = "cortez_analytics_session";
const catalogStorageKey = "cortez_analytics_catalog_entered_at";
const maxBatchSize = 20;
const flushDelay = 2000;

let sessionKey: string | null = null;
let consentState: "unknown" | "granted" | "denied" = "unknown";
let queue: QueuedEvent[] = [];
let flushTimer: number | null = null;
let lastPageViewKey = "";
let lastPageViewAt = 0;
const scrollThresholds = new Set<string>();

let context: AnalyticsContext = {
  language: "",
  currency: "",
  path: "",
  route: "",
  pageStartedAt: typeof performance !== "undefined" ? performance.now() : 0,
  referrerHost: "",
};

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.random() * 16 | 0;
    const value = char === "x" ? random : (random & 0x3 | 0x8);
    return value.toString(16);
  });
}

function getSessionKey(): string {
  if (sessionKey) return sessionKey;
  try {
    const existing = window.sessionStorage.getItem(sessionStorageKey);
    if (existing) {
      sessionKey = existing;
      return existing;
    }
    const next = uuid();
    window.sessionStorage.setItem(sessionStorageKey, next);
    sessionKey = next;
    return next;
  } catch {
    sessionKey = uuid();
    return sessionKey;
  }
}

function getReferrerHost(): string {
  try {
    if (!document.referrer) return "";
    const host = new URL(document.referrer).hostname.toLowerCase();
    if (!host || host === window.location.hostname.toLowerCase()) return "";
    return host;
  } catch {
    return "";
  }
}

function getDeviceType(): "mobile" | "tablet" | "desktop" | "unknown" {
  if (typeof window === "undefined") return "unknown";
  if (window.innerWidth < 768) return "mobile";
  if (window.innerWidth < 1024) return "tablet";
  return "desktop";
}

export function routeForPath(pathname: string): string {
  const path = stripLocalePrefix(pathname);
  if (path.startsWith("/dziela/")) return "/dziela/[slug]";
  if (path.startsWith("/katalogi/")) return "/katalogi/[slug]";
  if (path.startsWith("/galeria/")) return "/galeria/[roomId]";
  if (path.startsWith("/wystawy/")) return "/wystawy/[slug]";
  return path || "/";
}

export function setAnalyticsContext(next: Partial<AnalyticsContext>) {
  context = { ...context, ...next };
}

export function getAnalyticsSessionKey() {
  return getSessionKey();
}

export function clearAnalyticsSession() {
  try {
    window.sessionStorage.removeItem(sessionStorageKey);
  } catch {}
  sessionKey = null;
}

export function setAnalyticsConsentState(state: "unknown" | "granted" | "denied") {
  consentState = state;
  if (state !== "granted") {
    queue = [];
    if (flushTimer != null && typeof window !== "undefined") {
      window.clearTimeout(flushTimer);
      flushTimer = null;
    }
  } else if (typeof window !== "undefined") {
    const pathname = stripLocalePrefix(window.location.pathname);
    if (pathname === "/katalogi" || pathname.startsWith("/katalogi/") || pathname === "/dziela") markCatalogEntry();
  }
}

export function markCatalogEntry() {
  if (consentState !== "granted") return;
  try {
    if (!window.sessionStorage.getItem(catalogStorageKey)) {
      window.sessionStorage.setItem(catalogStorageKey, String(Date.now()));
    }
  } catch {}
}

export function getCatalogAge(): number | null {
  try {
    const raw = window.sessionStorage.getItem(catalogStorageKey);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, Date.now() - value) : null;
  } catch {
    return null;
  }
}

function sanitizeProps(props: AnalyticsProps): AnalyticsProps {
  const result: AnalyticsProps = {};
  for (const [key, value] of Object.entries(props)) {
    if (value == null || typeof value === "string" || typeof value === "boolean") result[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) result[key] = value;
  }
  return result;
}

export function track(name: AnalyticsEventName, props: AnalyticsProps = {}) {
  if (consentState !== "granted" || typeof window === "undefined") return;
  if (window.location.pathname.startsWith("/admin") || !context.path) return;
  const sanitizedProps = sanitizeProps(props);
  trackGa4Event(name, {
    ...sanitizedProps,
    language: context.language,
    currency: context.currency,
  });
  if (!enabled) return;

  queue.push({
    eventId: uuid(),
    name,
    occurredAt: new Date().toISOString(),
    path: context.path,
    route: context.route,
    pageTitle: document.title.slice(0, 160),
    referrerHost: context.referrerHost,
    language: context.language,
    currency: context.currency,
    targetPath: null,
    elementKey: null,
    elementTag: null,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    durationMs: Math.max(0, Math.round(performance.now() - context.pageStartedAt)),
    props: sanitizedProps,
  });

  if (queue.length >= maxBatchSize) void flushAnalytics();
  else scheduleFlush();
}

function scheduleFlush() {
  if (flushTimer != null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushAnalytics();
  }, flushDelay);
}

export function trackPageView() {
  if (consentState !== "granted" || typeof window === "undefined" || window.location.pathname.startsWith("/admin")) return;
  const key = `${context.path}?${window.location.search}`;
  const now = Date.now();
  if (key === lastPageViewKey && now - lastPageViewAt < 1000) return;
  lastPageViewKey = key;
  lastPageViewAt = now;
  context.pageStartedAt = performance.now();
  context.path = window.location.pathname;
  context.route = routeForPath(window.location.pathname);
  context.referrerHost = context.referrerHost || getReferrerHost();
  scrollThresholds.clear();
  track("page_view", {});
}

export function trackScrollDepth(depth: number) {
  if (depth !== 25 && depth !== 50 && depth !== 75 && depth !== 90) return;
  const key = `${context.path}:${depth}`;
  if (scrollThresholds.has(key)) return;
  scrollThresholds.add(key);
  track("scroll_depth", { depth_percent: depth });
}

export function trackUiClick(element: Element) {
  if (consentState !== "granted" || typeof window === "undefined" || window.location.pathname.startsWith("/admin") || !context.path) return;
  const key = element.getAttribute("data-analytics");
  if (!key) return;
  const tag = element.tagName.toLowerCase();
  const anchor = element instanceof HTMLAnchorElement ? element : element.closest("a");
  const isExternal = anchor instanceof HTMLAnchorElement && anchor.origin !== window.location.origin;
  const target = anchor instanceof HTMLAnchorElement ? anchor.pathname : null;
  const configuredName = element.getAttribute("data-analytics-event") as AnalyticsEventName | null;
  const eventName: AnalyticsEventName = configuredName ?? (isExternal ? "outbound_click" : "select_content");
  const props: AnalyticsProps = isExternal && anchor instanceof HTMLAnchorElement
    ? { destination_host: anchor.hostname, element_key: key.slice(0, 160) }
    : { element_key: key.slice(0, 160) };
  trackGa4Event(eventName, { ...props, language: context.language, currency: context.currency });
  if (!enabled) return;

  queue.push({
    eventId: uuid(),
    name: eventName,
    occurredAt: new Date().toISOString(),
    path: context.path,
    route: context.route,
    pageTitle: document.title.slice(0, 160),
    referrerHost: context.referrerHost,
    language: context.language,
    currency: context.currency,
    targetPath: target,
    elementKey: key.slice(0, 120),
    elementTag: tag.slice(0, 20),
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    durationMs: Math.max(0, Math.round(performance.now() - context.pageStartedAt)),
    props,
  });
  if (queue.length >= maxBatchSize) void flushAnalytics();
  else scheduleFlush();
}

export async function flushAnalytics() {
  if (!enabled || consentState !== "granted" || !supabaseUrl || !anonKey || !queue.length) return;
  const batch = queue.slice(0, maxBatchSize);
  queue = queue.slice(batch.length);
  if (flushTimer != null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }

  const payload = {
    sessionKey: getSessionKey(),
    language: context.language,
    currency: context.currency,
    consentState: "not_required",
    deviceType: getDeviceType(),
    webdriver: typeof navigator !== "undefined" && navigator.webdriver === true,
    isTest: process.env.NEXT_PUBLIC_ANALYTICS_TEST_MODE === "true",
    referrerHost: context.referrerHost,
    events: batch.map((event) => ({
      eventId: event.eventId,
      name: event.name,
      path: event.path,
      route: event.route,
      pageTitle: event.pageTitle,
      referrerHost: event.referrerHost,
      language: event.language,
      currency: event.currency,
      elementKey: event.elementKey,
      elementTag: event.elementTag,
      targetPath: event.targetPath,
      occurredAt: event.occurredAt,
      viewportWidth: event.viewportWidth,
      viewportHeight: event.viewportHeight,
      durationMs: event.durationMs,
      props: event.props,
    })),
  };

  try {
    await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/analytics`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Analytics is best-effort; a failed batch must not affect the page.
  }
}
