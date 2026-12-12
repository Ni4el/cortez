import { createClient } from "npm:@supabase/supabase-js@2";
import { cors } from "./cors.ts";
import { cleanText, parseAnalyticsPayload } from "./core.ts";

const json = (status: number, data: unknown) => new Response(JSON.stringify(data), {
  status,
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

function clientIp(request: Request): string {
  return request.headers.get("cf-connecting-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

async function hmac(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 20_000) return json(413, { error: "payload_too_large" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json(503, { error: "analytics_not_configured" });
  const client = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }

  const parsed = parseAnalyticsPayload(body);
  if (!parsed.ok) return json(400, { error: parsed.error });

  const payload = parsed.value;
  const userAgent = request.headers.get("user-agent") ?? "";
  const isBot = request.headers.get("cf-verified-bot") === "true"
    || payload.webdriver === true
    || /bot|crawler|spider|headless|lighthouse/i.test(userAgent);
  if (isBot) return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });

  const events = payload.events.filter((event) => !event.path?.startsWith("/admin"));
  if (!events.length) return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });

  const salt = Deno.env.get("ANALYTICS_RATE_SALT")?.trim() || "analytics-local-salt";
  const ipHash = await hmac(clientIp(request), salt);

  try {
    const limits = await Promise.all([
      client.rpc("consume_analytics_rate_limit", { p_key: `analytics:session:${payload.sessionKey}:min`, p_limit: 120, p_window_seconds: 60 }),
      client.rpc("consume_analytics_rate_limit", { p_key: `analytics:session:${payload.sessionKey}:hour`, p_limit: 2000, p_window_seconds: 3600 }),
      client.rpc("consume_analytics_rate_limit", { p_key: `analytics:ip:${ipHash}:hour`, p_limit: 600, p_window_seconds: 3600 }),
      client.rpc("consume_analytics_rate_limit", { p_key: `analytics:ip:${ipHash}:day`, p_limit: 5000, p_window_seconds: 86400 }),
    ]);
    if (limits.some((result) => result.error)) {
      return json(500, { error: "analytics_failed" });
    }
    if (limits.some((result) => result.data !== true)) {
      return json(429, { error: "rate_limited" });
    }

    const first = events[0];
    const sessionValues = {
      last_seen_at: new Date().toISOString(),
      language: payload.language ?? null,
      currency: payload.currency ?? null,
      device_type: payload.deviceType ?? "unknown",
      country_code: cleanText(request.headers.get("cf-ipcountry"), 2) || null,
      consent_state: payload.consentState ?? "unknown",
      is_bot: false,
      is_test: payload.isTest === true,
    };

    const existing = await client.from("analytics_sessions").select("session_key").eq("session_key", payload.sessionKey).maybeSingle();
    if (existing.error) throw new Error(`session_read: ${existing.error.message}`);

    if (existing.data) {
      const updated = await client.from("analytics_sessions").update(sessionValues).eq("session_key", payload.sessionKey);
      if (updated.error) throw new Error(`session_update: ${updated.error.message}`);
    } else {
      const inserted = await client.from("analytics_sessions").insert({
        session_key: payload.sessionKey,
        entry_path: first.path,
        referrer_host: payload.referrerHost ?? first.referrer_host,
        ...sessionValues,
      });
      if (inserted.error) {
        // A concurrent batch may have created the same session first.
        const retried = await client.from("analytics_sessions").update(sessionValues).eq("session_key", payload.sessionKey);
        if (retried.error) throw new Error(`session_insert: ${inserted.error.message}`);
      }
    }

    const rows = events.map((event) => ({
      ...event,
      referrer_host: event.referrer_host ?? payload.referrerHost ?? null,
      is_test: payload.isTest === true,
    }));
    const inserted = await client.from("analytics_events").upsert(rows, { onConflict: "event_id", ignoreDuplicates: true });
    if (inserted.error) throw new Error(`events_insert: ${inserted.error.message}`);

    return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("analytics ingestion failed:", error instanceof Error ? error.message : "unknown error");
    return json(500, { error: "analytics_failed" });
  }
});
