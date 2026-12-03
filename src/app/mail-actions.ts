"use server";

import { headers } from "next/headers";
import { createPublicSupabaseClient } from "@/lib/supabase/public";

export type MailActionResult = { ok: true } | { ok: false; error: string };

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function clientIp() {
  try {
    const values = await headers();
    return values.get("cf-connecting-ip")?.trim()
      || values.get("x-forwarded-for")?.split(",")[0]?.trim()
      || "";
  } catch {
    return "";
  }
}

async function functionErrorCode(error: unknown): Promise<string> {
  const context = (error as { context?: Response } | null)?.context;
  if (!context) return "";
  try {
    const payload = await context.clone().json() as { error?: unknown };
    return typeof payload?.error === "string" ? payload.error : "";
  } catch {
    return "";
  }
}

async function invokeMail(body: Record<string, unknown>): Promise<MailActionResult> {
  try {
    const supabase = createPublicSupabaseClient();
    const ip = await clientIp();
    const { error } = await supabase.functions.invoke("mail", { body: ip ? { ...body, clientIp: ip } : body });
    if (error) return { ok: false, error: await functionErrorCode(error) || "mail_failed" };
    return { ok: true };
  } catch {
    return { ok: false, error: "mail_failed" };
  }
}

export async function sendContactMessageAction(input: { sender: string; subject: string; message: string; website?: string; locale?: string }) {
  const sender = clean(input.sender, 254).toLowerCase();
  const subject = clean(input.subject, 200);
  const message = clean(input.message, 5000);
  if (clean(input.website, 100)) return { ok: true as const }; // Honeypot: silently ignore bots.
  if (!emailPattern.test(sender) || subject.length < 3 || message.length < 10) {
    return { ok: false as const, error: "Uzupełnij poprawny adres e-mail, temat i wiadomość." };
  }
  return invokeMail({ kind: "contact", sender, subject, message, locale: clean(input.locale, 12) });
}

export async function sendInquiryAction(input: { email: string; subject: string; message: string; title: string; size?: string; slug?: string; website?: string; locale?: string }) {
  const email = clean(input.email, 254).toLowerCase();
  const subject = clean(input.subject, 200);
  const message = clean(input.message, 5000);
  if (clean(input.website, 100)) return { ok: true as const };
  if (!emailPattern.test(email) || subject.length < 3 || message.length < 5) {
    return { ok: false as const, error: "Uzupełnij poprawny adres e-mail, temat i wiadomość." };
  }
  return invokeMail({
    kind: "inquiry", email, subject, message,
    title: clean(input.title, 200), size: clean(input.size, 100), slug: clean(input.slug, 160), locale: clean(input.locale, 12),
  });
}

export async function sendReservationEmailAction(input: { reservationId: string; email: string; locale?: string }) {
  const reservationId = clean(input.reservationId, 36);
  const email = clean(input.email, 254).toLowerCase();
  if (!uuidPattern.test(reservationId) || !emailPattern.test(email)) return { ok: false as const, error: "Nieprawidłowe dane rezerwacji." };
  return invokeMail({ kind: "reservation", reservationId, email, locale: clean(input.locale, 12) });
}
