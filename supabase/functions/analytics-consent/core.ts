export type ConsentAction = "record" | "withdraw" | "delete" | "export";

export type ConsentPayload = {
  kind: ConsentAction;
  consentId: string;
  analytics: boolean;
  marketing: boolean;
  bannerVersion: string;
  privacyVersion: string;
  language: string;
  sessionKey: string | null;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function parseConsentPayload(input: unknown): { ok: true; value: ConsentPayload } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "invalid_payload" };
  const body = input as Record<string, unknown>;
  const kind = cleanText(body.kind, 20);
  if (!["record", "withdraw", "delete", "export"].includes(kind)) return { ok: false, error: "invalid_kind" };
  if (!isUuid(body.consentId)) return { ok: false, error: "invalid_consent_id" };
  const consentId = body.consentId;
  const sessionKey = body.sessionKey == null ? null : body.sessionKey;
  if (sessionKey !== null && !isUuid(sessionKey)) return { ok: false, error: "invalid_session" };
  if ((kind === "withdraw" || kind === "delete" || kind === "export") && sessionKey === null) {
    return { ok: false, error: "session_required" };
  }
  if (kind === "record" && typeof body.analytics !== "boolean") return { ok: false, error: "invalid_decision" };
  const bannerVersion = cleanText(body.bannerVersion, 64);
  const privacyVersion = cleanText(body.privacyVersion, 64);
  const language = cleanText(body.language, 12);
  if (kind !== "export" && (!bannerVersion || !privacyVersion || !language)) {
    return { ok: false, error: "invalid_metadata" };
  }

  return {
    ok: true,
    value: {
      kind: kind as ConsentAction,
      consentId,
      analytics: body.analytics === true,
      marketing: body.marketing === true,
      bannerVersion,
      privacyVersion,
      language,
      sessionKey,
    },
  };
}
