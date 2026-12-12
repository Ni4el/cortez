import { createClient } from "npm:@supabase/supabase-js@2";
import { cors } from "./cors.ts";
import { parseConsentPayload } from "./core.ts";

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
  if (length > 8_000) return json(413, { error: "payload_too_large" });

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
  const parsed = parseConsentPayload(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  const payload = parsed.value;

  const salt = Deno.env.get("ANALYTICS_RATE_SALT")?.trim() || "analytics-local-salt";
  const ipHash = await hmac(clientIp(request), salt);
  try {
    const limits = await Promise.all([
      client.rpc("consume_analytics_rate_limit", { p_key: `consent:consent:${payload.consentId}:min`, p_limit: 30, p_window_seconds: 60 }),
      client.rpc("consume_analytics_rate_limit", { p_key: `consent:ip:${ipHash}:min`, p_limit: 60, p_window_seconds: 60 }),
    ]);
    if (limits.some((result) => result.error)) return json(500, { error: "analytics_failed" });
    if (limits.some((result) => result.data !== true)) return json(429, { error: "rate_limited" });

    if (payload.kind === "record") {
      const decision = payload.analytics ? "granted" : "denied";
      const { error } = await client.from("analytics_consent_log").insert({
        consent_id: payload.consentId,
        decision,
        analytics: payload.analytics,
        marketing: false,
        banner_version: payload.bannerVersion,
        privacy_version: payload.privacyVersion,
        language: payload.language,
      });
      if (error) throw new Error(`consent_insert: ${error.message}`);
      return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });
    }

    if (payload.kind === "withdraw" || payload.kind === "delete") {
      if (!payload.sessionKey) return json(400, { error: "session_required" });
      const decision = payload.kind === "withdraw" ? "withdrawn" : "deleted";
      const { error: logError } = await client.from("analytics_consent_log").insert({
        consent_id: payload.consentId,
        decision,
        analytics: false,
        marketing: false,
        banner_version: payload.bannerVersion,
        privacy_version: payload.privacyVersion,
        language: payload.language,
      });
      if (logError) throw new Error(`consent_insert: ${logError.message}`);
      const events = await client.from("analytics_events").delete().eq("session_key", payload.sessionKey);
      if (events.error) throw new Error(`events_delete: ${events.error.message}`);
      const sessions = await client.from("analytics_sessions").delete().eq("session_key", payload.sessionKey);
      if (sessions.error) throw new Error(`sessions_delete: ${sessions.error.message}`);
      return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });
    }

    if (!payload.sessionKey) return json(400, { error: "session_required" });
    const [log, sessions, events] = await Promise.all([
      client.from("analytics_consent_log").select("*").eq("consent_id", payload.consentId).order("created_at", { ascending: false }),
      client.from("analytics_sessions").select("*").eq("session_key", payload.sessionKey).limit(1),
      client.from("analytics_events").select("*").eq("session_key", payload.sessionKey).order("received_at", { ascending: false }).limit(1000),
    ]);
    const error = log.error ?? sessions.error ?? events.error;
    if (error) throw new Error(`export_read: ${error.message}`);
    return json(200, {
      consentLog: log.data ?? [],
      sessions: sessions.data ?? [],
      events: events.data ?? [],
    });
  } catch (error) {
    console.error("analytics consent failed:", error instanceof Error ? error.message : "unknown error");
    return json(500, { error: "analytics_failed" });
  }
});
