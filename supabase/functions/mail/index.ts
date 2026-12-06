import { createClient } from "npm:@supabase/supabase-js@2";
import { cors } from "./cors.ts";
import {
  acknowledgmentMessage, buyerReservationMessage, cleanText, contactMessage, galleryReservationMessage,
  inquiryMessage, isEmail, normalizeEmail, normalizeLocale, parseContact, parseInquiry, parseReservation,
  reservationReminderMessage, type BankDetails,
} from "./core.ts";
import { sendZohoMail, type ZohoConfig } from "./zoho.ts";

type MailClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
};
type Settings = { zoho: ZohoConfig; galleryEmail: string; galleryCc: string[]; siteUrl?: string; bank: BankDetails | null };

const json = (status: number, data: unknown) => new Response(JSON.stringify(data), {
  status,
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

function config(): Settings | null {
  const clientId = Deno.env.get("ZOHO_CLIENT_ID")?.trim();
  const clientSecret = Deno.env.get("ZOHO_CLIENT_SECRET")?.trim();
  const refreshToken = Deno.env.get("ZOHO_REFRESH_TOKEN")?.trim();
  const accountId = Deno.env.get("ZOHO_ACCOUNT_ID")?.trim();
  if (!clientId || !clientSecret || !refreshToken || !accountId) return null;
  const fromAddress = Deno.env.get("MAIL_FROM")?.trim() || "kontakt@cortez-malarz.pl";
  const galleryEmail = Deno.env.get("MAIL_TO")?.trim() || fromAddress;
  const galleryCc = (Deno.env.get("MAIL_CC") ?? "")
    .split(/[;,]/)
    .map((value) => normalizeEmail(value))
    .filter((value) => value && isEmail(value) && value !== normalizeEmail(fromAddress) && value !== normalizeEmail(galleryEmail))
    .filter((value, index, values) => values.indexOf(value) === index);
  const recipient = Deno.env.get("BANK_RECIPIENT")?.trim() || "";
  const account = Deno.env.get("BANK_ACCOUNT")?.trim() || "";
  const bank = recipient && account && !/[\[\]]/.test(recipient) && !/[\[\]]/.test(account)
    ? { recipient, account, titlePrefix: Deno.env.get("BANK_TRANSFER_TITLE_PREFIX")?.trim() || "Zakup obrazu" }
    : null;
  return {
    zoho: {
      clientId, clientSecret, refreshToken, accountId, fromAddress,
      accountsBase: Deno.env.get("ZOHO_ACCOUNTS_BASE")?.trim() || "https://accounts.zoho.eu",
      mailBase: Deno.env.get("ZOHO_MAIL_BASE")?.trim() || "https://mail.zoho.eu",
    },
    galleryEmail, galleryCc,
    siteUrl: Deno.env.get("SITE_URL")?.trim().replace(/\/$/, "") || undefined,
    bank,
  };
}

async function digest(value: string): Promise<string> {
  const data = new TextEncoder().encode(`${Deno.env.get("MAIL_RATE_SALT") ?? "cortez-mail"}:${value}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function clientIp(request: Request, body: Record<string, unknown>): string {
  return cleanText(body.clientIp, 64)
    || request.headers.get("cf-connecting-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

async function allowed(client: MailClient, key: string, limit: number, seconds: number): Promise<boolean> {
  const { data, error } = await client.rpc("consume_mail_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: seconds });
  if (error) throw new Error(`rate_limit: ${error.message}`);
  return data === true;
}

async function rateLimit(client: MailClient, request: Request, body: Record<string, unknown>, email: string, kind: string): Promise<boolean> {
  const ip = clientIp(request, body);
  const emailKey = `${kind}:email:${await digest(email)}`;
  const ipKey = `${kind}:ip:${await digest(ip)}`;
  if (!await allowed(client, emailKey, 5, 3600)) return false;
  if (!await allowed(client, `${emailKey}:day`, 20, 86400)) return false;
  if (!await allowed(client, ipKey, 12, 3600)) return false;
  if (!await allowed(client, `${ipKey}:day`, 40, 86400)) return false;
  return true;
}

async function deliver(settings: Settings | null, to: string, message: { subject: string; html: string }, cc: string[] = []) {
  if (!settings) throw new Error("mail_not_configured");
  return sendZohoMail(settings.zoho, { to, cc, subject: message.subject, html: message.html });
}

function canAcknowledge(email: string, settings: Settings): boolean {
  const normalized = normalizeEmail(email);
  const own = [settings.galleryEmail, settings.zoho.fromAddress, ...settings.galleryCc].map(normalizeEmail);
  return !own.includes(normalized) && !/^(no-?reply|mailer-daemon|postmaster)@/i.test(normalized);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 40_000) return json(413, { error: "payload_too_large" });

  const settings = config();
  if (!settings) return json(503, { error: "mail_not_configured" });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json(503, { error: "mail_not_configured" });
  const client = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } }) as unknown as MailClient;

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const kind = cleanText(body.kind, 40);

  try {
    if (kind === "reservation-reminders") {
      const expected = Deno.env.get("MAIL_CRON_SECRET");
      const supplied = request.headers.get("x-cron-secret");
      if (!expected || !supplied || supplied !== expected) return json(403, { error: "forbidden" });
      const now = new Date();
      const { data: reservations, error } = await client
        .from("artwork_reservations")
        .select("id,buyer_email,expires_at,locale,artworks(title,size,slug)")
        .eq("status", "active")
        .is("reminder_sent_at", null)
        .gt("expires_at", now.toISOString())
        .lte("expires_at", new Date(now.getTime() + 3 * 86400000).toISOString())
        .order("expires_at")
        .limit(100);
      if (error) throw new Error(`reminder_read: ${error.message}`);
      let sent = 0;
      let failed = 0;
      for (const reservation of reservations ?? []) {
        const { data: claimed, error: claimError } = await client.from("artwork_reservations")
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq("id", reservation.id).is("reminder_sent_at", null).select("id").maybeSingle();
        if (claimError) throw new Error(`reminder_claim: ${claimError.message}`);
        if (!claimed) continue;
        const artwork = (Array.isArray(reservation.artworks) ? reservation.artworks[0] : reservation.artworks) as { title?: string | null; size?: string | null } | null;
        try {
          await deliver(settings, reservation.buyer_email, reservationReminderMessage({
            title: artwork?.title || "Obraz",
            size: artwork?.size,
            expiresAt: reservation.expires_at,
            locale: normalizeLocale(reservation.locale),
            galleryEmail: settings.galleryEmail,
            bank: settings.bank,
          }));
          sent++;
        } catch (error) {
          failed++;
          await client.from("artwork_reservations").update({ reminder_sent_at: null }).eq("id", reservation.id);
          console.error("reservation reminder failed:", error instanceof Error ? error.message : "unknown error");
        }
      }
      return json(200, { ok: true, sent, failed });
    }

    if (kind === "contact") {
      if (cleanText(body.website, 100)) return json(200, { ok: true });
      const parsed = parseContact(body);
      if (!parsed.ok) return json(400, { error: parsed.error });
      if (!await rateLimit(client, request, body, parsed.value.sender, "contact")) return json(429, { error: "rate_limited" });
      await deliver(settings, settings.galleryEmail, contactMessage(parsed.value), settings.galleryCc);
      if (canAcknowledge(parsed.value.sender, settings)) {
        try {
          await deliver(settings, parsed.value.sender, acknowledgmentMessage({ ...parsed.value, kind: "contact" }));
        } catch (error) {
          console.error("contact acknowledgment failed:", error instanceof Error ? error.message : "unknown error");
        }
      }
      return json(200, { ok: true });
    }

    if (kind === "inquiry") {
      if (cleanText(body.website, 100)) return json(200, { ok: true });
      const parsed = parseInquiry(body);
      if (!parsed.ok) return json(400, { error: parsed.error });
      if (!await rateLimit(client, request, body, parsed.value.email, "inquiry")) return json(429, { error: "rate_limited" });
      await deliver(settings, settings.galleryEmail, inquiryMessage(parsed.value, settings.siteUrl), settings.galleryCc);
      if (canAcknowledge(parsed.value.email, settings)) {
        try {
          await deliver(settings, parsed.value.email, acknowledgmentMessage({
            sender: parsed.value.email, subject: parsed.value.subject, message: parsed.value.message,
            locale: parsed.value.locale, kind: "inquiry", title: parsed.value.title, size: parsed.value.size,
          }));
        } catch (error) {
          console.error("inquiry acknowledgment failed:", error instanceof Error ? error.message : "unknown error");
        }
      }
      return json(200, { ok: true });
    }

    if (kind === "reservation") {
      const parsed = parseReservation(body);
      if (!parsed.ok) return json(400, { error: parsed.error });
      const { data: reservation, error } = await client
        .from("artwork_reservations")
        .select("id,buyer_email,status,expires_at,buyer_confirmation_sent_at,gallery_notification_sent_at,artworks(title,size,slug)")
        .eq("id", parsed.reservationId)
        .maybeSingle();
      if (error) throw new Error(`reservation_read: ${error.message}`);
      if (!reservation) return json(404, { error: "reservation_not_found" });
      const artwork = (Array.isArray(reservation.artworks) ? reservation.artworks[0] : reservation.artworks) as { title?: string | null; size?: string | null } | null;
      if (!artwork?.title || normalizeEmail(reservation.buyer_email) !== parsed.email) return json(403, { error: "reservation_mismatch" });
      if (reservation.status !== "active" || new Date(reservation.expires_at).getTime() <= Date.now()) return json(409, { error: "reservation_inactive" });

      let buyerSent = false;
      let gallerySent = false;
      if (!reservation.buyer_confirmation_sent_at) {
        const { data: claimed, error: claimError } = await client.from("artwork_reservations")
          .update({ buyer_confirmation_sent_at: new Date().toISOString() })
          .eq("id", parsed.reservationId).is("buyer_confirmation_sent_at", null).select("id").maybeSingle();
        if (claimError) throw new Error(`reservation_claim: ${claimError.message}`);
        if (claimed) {
          try {
            await deliver(settings, parsed.email, buyerReservationMessage({
              title: artwork.title, size: artwork.size, expiresAt: reservation.expires_at,
              locale: parsed.locale, galleryEmail: settings.galleryEmail, bank: settings.bank,
            }));
            buyerSent = true;
          } catch (error) {
            await client.from("artwork_reservations").update({ buyer_confirmation_sent_at: null }).eq("id", parsed.reservationId);
            throw error;
          }
        }
      }
      if (!reservation.gallery_notification_sent_at) {
        const { data: claimed, error: claimError } = await client.from("artwork_reservations")
          .update({ gallery_notification_sent_at: new Date().toISOString() })
          .eq("id", parsed.reservationId).is("gallery_notification_sent_at", null).select("id").maybeSingle();
        if (claimError) throw new Error(`reservation_claim: ${claimError.message}`);
        if (claimed) {
          try {
            await deliver(settings, settings.galleryEmail, galleryReservationMessage({
              title: artwork.title, size: artwork.size, buyerEmail: parsed.email,
              expiresAt: reservation.expires_at, reservationId: parsed.reservationId,
              adminUrl: settings.siteUrl ? `${settings.siteUrl}/admin` : undefined,
            }), settings.galleryCc);
            gallerySent = true;
          } catch (error) {
            await client.from("artwork_reservations").update({ gallery_notification_sent_at: null }).eq("id", parsed.reservationId);
            throw error;
          }
        }
      }
      return json(200, { ok: true, buyerSent, gallerySent });
    }

    return json(400, { error: "unknown_kind" });
  } catch (error) {
    console.error("mail delivery failed:", error instanceof Error ? error.message : "unknown error");
    return json(502, { error: "mail_delivery_failed" });
  }
});
