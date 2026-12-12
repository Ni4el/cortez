export const analyticsEventNames = new Set([
  "page_view",
  "catalog_view",
  "artwork_view",
  "buy_open",
  "reservation_submit",
  "reservation_success",
  "reservation_error",
  "buy_cancel",
  "inquiry_open",
  "inquiry_submit",
  "language_change",
  "currency_change",
  "filter_change",
  "room_open",
  "view_open",
  "artwork_zoom",
  "scroll_depth",
  "engagement_time",
  "outbound_click",
  "select_content",
]);

export const eventPropKeys: Record<string, Set<string>> = {
  page_view: new Set(),
  catalog_view: new Set(["sort", "active_filter_count"]),
  artwork_view: new Set(["artwork_slug"]),
  buy_open: new Set(["artwork_slug", "catalog_age_ms", "session_catalog_age_ms"]),
  reservation_submit: new Set(["artwork_slug"]),
  reservation_success: new Set(["artwork_slug"]),
  reservation_error: new Set(["artwork_slug", "error_code"]),
  buy_cancel: new Set(["artwork_slug", "stage"]),
  inquiry_open: new Set(["artwork_slug"]),
  inquiry_submit: new Set(["artwork_slug"]),
  language_change: new Set(["from_language", "to_language"]),
  currency_change: new Set(["from_currency", "to_currency"]),
  filter_change: new Set(["sort", "active_filter_count", "filter_name", "filter_value"]),
  room_open: new Set(["room_slug"]),
  view_open: new Set(["view_slug", "artwork_slug"]),
  artwork_zoom: new Set(["artwork_slug"]),
  scroll_depth: new Set(["depth_percent"]),
  engagement_time: new Set(["engagement_ms"]),
  outbound_click: new Set(["destination_host", "element_key"]),
  select_content: new Set(["element_key"]),
};

export type AnalyticsEventInput = {
  eventId: string;
  name: string;
  path?: string;
  route?: string;
  pageTitle?: string;
  referrerHost?: string;
  language?: string;
  currency?: string;
  elementKey?: string;
  elementTag?: string;
  targetPath?: string;
  occurredAt?: string | null;
  props?: Record<string, unknown>;
};

export type AnalyticsPayload = {
  sessionKey: string;
  language?: string;
  currency?: string;
  consentState?: "unknown" | "granted" | "denied" | "not_required";
  deviceType?: "mobile" | "tablet" | "desktop" | "unknown";
  webdriver?: boolean;
  isTest?: boolean;
  referrerHost?: string;
  events: AnalyticsEventInput[];
};

export type ParsedEvent = {
  event_id: string;
  session_key: string;
  event_name: string;
  occurred_at: string | null;
  path: string | null;
  route: string | null;
  page_title: string | null;
  referrer_host: string | null;
  element_key: string | null;
  element_tag: string | null;
  target_path: string | null;
  language: string | null;
  currency: string | null;
  device_type: string | null;
  viewport_width: number | null;
  viewport_height: number | null;
  duration_ms: number | null;
  props: Record<string, string | number | boolean | null>;
};

export type ParsedPayload = Omit<AnalyticsPayload, "events"> & { events: ParsedEvent[] };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function cleanPath(value: unknown): string | null {
  const raw = cleanText(value, 300);
  if (!raw) return null;
  const withoutQuery = raw.split(/[?#]/)[0];
  return withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
}

export function cleanHost(value: unknown): string | null {
  const raw = cleanText(value, 300);
  if (!raw) return null;
  try {
    return new URL(raw.startsWith("http") ? raw : `https://${raw}`).hostname.slice(0, 120);
  } catch {
    return null;
  }
}

function sanitizeProps(value: unknown, allowedKeys: Set<string>): { ok: true; value: Record<string, string | number | boolean | null> } | { ok: false } {
  if (value == null) return { ok: true, value: {} };
  if (typeof value !== "object" || Array.isArray(value)) return { ok: false };
  const result: Record<string, string | number | boolean | null> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!allowedKeys.has(key)) return { ok: false };
    if (raw == null) {
      result[key] = null;
    } else if (typeof raw === "string") {
      result[key] = raw.trim().slice(0, 160);
    } else if (typeof raw === "number") {
      if (!Number.isFinite(raw)) return { ok: false };
      result[key] = raw;
    } else if (typeof raw === "boolean") {
      result[key] = raw;
    } else {
      return { ok: false };
    }
  }
  if (JSON.stringify(result).length > 4000) return { ok: false };
  return { ok: true, value: result };
}

function cleanOccurredAt(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  if (Math.abs(Date.now() - parsed.getTime()) > 10 * 60 * 1000) return null;
  return parsed.toISOString();
}

export function parseAnalyticsPayload(input: unknown): { ok: true; value: ParsedPayload } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "invalid_payload" };
  const body = input as Record<string, unknown>;
  if (!isUuid(body.sessionKey)) return { ok: false, error: "invalid_session" };
  const sessionKey = body.sessionKey;
  const rawEvents = Array.isArray(body.events) ? body.events : [];
  if (rawEvents.length < 1 || rawEvents.length > 20) return { ok: false, error: "invalid_events" };

  const language = cleanText(body.language, 12) || null;
  const currency = cleanText(body.currency, 8) || null;
  const consentState = body.consentState === "granted" || body.consentState === "denied" || body.consentState === "not_required"
    ? body.consentState
    : "unknown";
  const deviceType = body.deviceType === "mobile" || body.deviceType === "tablet" || body.deviceType === "desktop"
    ? body.deviceType
    : "unknown";
  const referrerHost = cleanHost(body.referrerHost);
  const webdriver = body.webdriver === true;
  const isTest = body.isTest === true;

  const events: ParsedEvent[] = [];
  for (const raw of rawEvents) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "invalid_event" };
    const event = raw as Record<string, unknown>;
    const eventId = event.eventId;
    if (!isUuid(eventId)) return { ok: false, error: "invalid_event_id" };
    const name = cleanText(event.name, 64);
    if (!analyticsEventNames.has(name)) return { ok: false, error: "invalid_event_name" };
    const allowedKeys = eventPropKeys[name] ?? new Set<string>();
    const props = sanitizeProps(event.props, allowedKeys);
    if (!props.ok) return { ok: false, error: "invalid_props" };
    events.push({
      event_id: eventId,
      session_key: sessionKey,
      event_name: name,
      occurred_at: cleanOccurredAt(event.occurredAt),
      path: cleanPath(event.path),
      route: cleanPath(event.route),
      page_title: cleanText(event.pageTitle, 160) || null,
      referrer_host: referrerHost,
      element_key: cleanText(event.elementKey, 120) || null,
      element_tag: cleanText(event.elementTag, 20) || null,
      target_path: cleanPath(event.targetPath),
      language: cleanText(event.language, 12) || language,
      currency: cleanText(event.currency, 8) || currency,
      device_type: deviceType,
      viewport_width: typeof event.viewportWidth === "number" && Number.isFinite(event.viewportWidth) ? Math.max(0, Math.min(10000, Math.round(event.viewportWidth))) : null,
      viewport_height: typeof event.viewportHeight === "number" && Number.isFinite(event.viewportHeight) ? Math.max(0, Math.min(10000, Math.round(event.viewportHeight))) : null,
      duration_ms: typeof event.durationMs === "number" && Number.isFinite(event.durationMs) ? Math.max(0, Math.min(86_400_000, Math.round(event.durationMs))) : null,
      props: props.value,
    });
  }

  return {
    ok: true,
    value: {
      sessionKey,
      language: language ?? undefined,
      currency: currency ?? undefined,
      consentState,
      deviceType,
      webdriver,
      isTest,
      referrerHost: referrerHost ?? undefined,
      events,
    },
  };
}
