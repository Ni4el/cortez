import { createClient } from "npm:@supabase/supabase-js@2";
import { fetchCatalog, filterIgnoredProducts, reconcileCatalog } from "./core.ts";
import { cors } from "./cors.ts";

const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function notify(subject: string, message: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  const to = Deno.env.get("AHG36_REPORT_EMAIL");
  const from = Deno.env.get("AHG36_REPORT_FROM");
  if (!key || !to || !from) return;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ from, to: [to], subject, text: message }),
  });
  if (!response.ok) throw new Error(`Email HTTP ${response.status}`);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed" });
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const cronSecret = Deno.env.get("AHG36_CRON_SECRET");
  if (!url || !key || !cronSecret) return reply(503, { error: "Brak konfiguracji synchronizacji." });
  const client = createClient(url, key, { auth: { persistSession: false } });
  const suppliedSecret = request.headers.get("x-cron-secret");
  const cronAuthorized = suppliedSecret === cronSecret;
  if (!cronAuthorized) {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return reply(401, { error: "Brak autoryzacji." });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return reply(401, { error: "Nieprawidłowa sesja." });
    const admin = await client.from("admin_users").select("user_id").eq("user_id", data.user.id).maybeSingle();
    if (admin.error || !admin.data) return reply(403, { error: "Brak uprawnień administratora." });
  } else {
    const settings = await client.from("ahg36_sync_settings").select("automation_enabled,interval_days,last_sync_at").eq("id", true).single();
    if (settings.error) return reply(503, { error: "Brak ustawień automatycznej synchronizacji." });
    if (!settings.data?.automation_enabled) return reply(200, { status: "skipped", reason: "Automatyczna synchronizacja jest wyłączona." });
    const intervalDays = Number(settings.data.interval_days ?? 1);
    const lastSyncAt = settings.data.last_sync_at ? new Date(settings.data.last_sync_at).getTime() : null;
    if (lastSyncAt && Date.now() - lastSyncAt < intervalDays * 86400000) {
      return reply(200, { status: "skipped", reason: "Kolejna synchronizacja nie jest jeszcze wymagana." });
    }
  }
  const started = await client.rpc("ahg36_start_run");
  if (started.error) return reply(409, { error: "Synchronizacja jest już uruchomiona lub baza nie jest gotowa." });
  const runId = started.data as string;
  try {
    const catalog = await fetchCatalog();
    const previous = await client.from("ahg36_sync_runs").select("report_data").in("status", ["success", "partial"])
      .order("started_at", { ascending: false }).limit(1).maybeSingle();
    if (previous.error) throw new Error(`Supabase: ${previous.error.message}`);
    const baseline = previous.data?.report_data as { offer_count?: number; archive_count?: number } | undefined;
    if ((baseline?.offer_count && catalog.offer.length < baseline.offer_count * 0.8) ||
        (baseline?.archive_count && catalog.archive.length < baseline.archive_count * 0.8)) {
      throw new Error("Nieoczekiwany spadek liczby produktów; wymagane sprawdzenie kompletności.");
    }
    async function pages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
      const rows: T[] = [];
      for (let offset = 0; ; offset += 500) {
        const result = await query(offset, offset + 499);
        if (result.error) throw new Error(`Supabase: ${result.error.message}`);
        rows.push(...(result.data ?? []));
        if (!result.data || result.data.length < 500) return rows;
      }
    }
    const [links, artworks, authors, translations, ignored] = await Promise.all([
      pages((from, to) => client.from("artwork_external_sources").select("*").eq("source", "ahg36").order("id").range(from, to)),
      pages((from, to) => client.from("artworks").select("id,title,size,author").order("id").range(from, to)),
      pages((from, to) => client.from("authors").select("id").eq("name", "Zbigniew Cortez Zając").order("id").range(from, to)),
      pages((from, to) => client.from("artwork_translations").select("artwork_id,title").order("artwork_id").order("language_code").range(from, to)),
      pages((from, to) => client.from("ahg36_ignored_products").select("external_product_id,external_url").eq("source", "ahg36").order("external_product_id").range(from, to)),
    ]);
    const offer = filterIgnoredProducts(catalog.offer, ignored, links);
    const archiveProducts = filterIgnoredProducts(catalog.archive, ignored, links);
    const ignoredCount = catalog.offer.length + catalog.archive.length - offer.length - archiveProducts.length;
    const matched = reconcileCatalog(offer, archiveProducts, links, artworks, authors.map((author) => author.id), translations);
    const matchedCount = matched.observations.length - matched.missing.length;
    const report = { found_count: catalog.offer.length + catalog.archive.length, offer_count: catalog.offer.length,
      archive_count: catalog.archive.length, matched_count: matchedCount, ignored_count: ignoredCount,
      missing_count: matched.missing.length, review: matched.review, missing: matched.missing };
    const result = await client.rpc("ahg36_apply_observations", { p_run_id: runId, p_observations: matched.observations, p_report: report });
    if (result.error) throw new Error(`Supabase: ${result.error.message}`);
    const settingsUpdate = await client.from("ahg36_sync_settings").update({ last_sync_at: new Date().toISOString() }).eq("id", true);
    if (settingsUpdate.error) console.error("AHG36 last sync update failed:", settingsUpdate.error.message);
    const completed = await client.from("ahg36_sync_runs").select("status,updated_count,price_changes,quantity_changes").eq("id", runId).single();
    if (completed.error) console.error("AHG36 report read failed:", completed.error.message);
    else if (completed.data && (completed.data.updated_count + completed.data.price_changes + completed.data.quantity_changes > 0 || Deno.env.get("AHG36_REPORT_SUMMARY") === "true")) {
      try {
        await notify("Raport synchronizacji AHG36", `Uruchomienie ${runId} (${completed.data.status}).\nZnaleziono: ${report.found_count}; dopasowano: ${matchedCount}; zmiany statusu: ${completed.data.updated_count}; ceny: ${completed.data.price_changes}; ilości: ${completed.data.quantity_changes}; brakujące: ${matched.missing.length}; do weryfikacji: ${matched.review.length}; ignorowane: ${ignoredCount}.\nSzczegóły są dostępne w panelu administracyjnym.`);
      } catch (emailError) { console.error("AHG36 report email failed:", emailError); }
    }
    return reply(200, { id: runId, status: completed.data?.status ?? "unknown", ...report });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nieznany błąd synchronizacji.";
    console.error("AHG36 sync failed:", message);
    const saved = await client.from("ahg36_sync_runs").update({ status: "failed", finished_at: new Date().toISOString(), error_message: message }).eq("id", runId).eq("status", "running");
    if (saved.error) console.error("AHG36 failed run could not be recorded:", saved.error.message);
    try { await notify("Błąd synchronizacji AHG36", `Synchronizacja ${runId} zakończyła się błędem: ${message}`); } catch (emailError) { console.error("AHG36 email failed:", emailError); }
    return reply(500, { id: runId, error: message });
  }
});
