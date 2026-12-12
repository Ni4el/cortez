"use client";

export const CONSENT_BANNER_VERSION = "2026-12-12.1";
export const PRIVACY_VERSION = "2026-12-12";

const CONSENT_ID_KEY = "cortez_consent_id_v1";
let memoryConsentId = "";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.random() * 16 | 0;
    const value = char === "x" ? random : (random & 0x3 | 0x8);
    return value.toString(16);
  });
}

export function getConsentId(): string {
  if (typeof window === "undefined") return "";
  if (memoryConsentId) return memoryConsentId;
  try {
    const existing = window.localStorage.getItem(CONSENT_ID_KEY);
    if (existing) {
      memoryConsentId = existing;
      return existing;
    }
    const next = uuid();
    window.localStorage.setItem(CONSENT_ID_KEY, next);
    memoryConsentId = next;
    return next;
  } catch {
    memoryConsentId = uuid();
    return memoryConsentId;
  }
}

async function post(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  if (!supabaseUrl || !anonKey) return null;
  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/analytics-consent`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", apikey: anonKey },
      body: JSON.stringify(body),
    });
    if (!response.ok) return null;
    if (response.status === 204) return { ok: true };
    return await response.json() as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function recordConsent(input: {
  consentId: string;
  analytics: boolean;
  language: string;
}) {
  return post({
    kind: "record",
    consentId: input.consentId,
    analytics: input.analytics,
    marketing: false,
    bannerVersion: CONSENT_BANNER_VERSION,
    privacyVersion: PRIVACY_VERSION,
    language: input.language,
  });
}

export function withdrawAnalytics(input: {
  consentId: string;
  sessionKey: string;
  language: string;
}) {
  return post({
    kind: "withdraw",
    consentId: input.consentId,
    sessionKey: input.sessionKey,
    bannerVersion: CONSENT_BANNER_VERSION,
    privacyVersion: PRIVACY_VERSION,
    language: input.language,
  });
}

export function deleteAnalyticsData(input: {
  consentId: string;
  sessionKey: string;
  language: string;
}) {
  return post({
    kind: "delete",
    consentId: input.consentId,
    sessionKey: input.sessionKey,
    bannerVersion: CONSENT_BANNER_VERSION,
    privacyVersion: PRIVACY_VERSION,
    language: input.language,
  });
}

export function exportAnalyticsData(input: {
  consentId: string;
  sessionKey: string;
}) {
  return post({
    kind: "export",
    consentId: input.consentId,
    sessionKey: input.sessionKey,
  });
}
