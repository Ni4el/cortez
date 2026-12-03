import {
  acknowledgmentMessage, buyerReservationMessage, contactMessage, escapeHtml, galleryReservationMessage,
  inquiryMessage, normalizeLocale, parseContact, parseInquiry, parseReservation, reservationReminderMessage,
} from "./core.ts";
import { clearZohoTokenCache, sendZohoMail, type ZohoConfig } from "./zoho.ts";

function assert(condition: unknown, message = "Assertion failed"): asserts condition {
  if (!condition) throw new Error(message);
}

const zoho: ZohoConfig = {
  clientId: "client", clientSecret: "secret", refreshToken: "refresh", accountId: "42",
  accountsBase: "https://accounts.zoho.eu", mailBase: "https://mail.zoho.eu", fromAddress: "biuro@example.com",
};

Deno.test("contact validates address, subject and message", () => {
  const valid = parseContact({ sender: " Jan@Example.com ", subject: "Pytanie", message: "To jest wystarczająco długa wiadomość." });
  assert(valid.ok && valid.value.sender === "jan@example.com");
  assert(!parseContact({ sender: "zly", subject: "Pytanie", message: "To jest wystarczająco długa wiadomość." }).ok);
  assert(!parseContact({ sender: "jan@example.com", subject: "x", message: "To jest wystarczająco długa wiadomość." }).ok);
});

Deno.test("inquiry and reservation reject malformed identifiers", () => {
  assert(parseInquiry({ email: "jan@example.com", subject: "Obraz", message: "Proszę o informacje", title: "Magpie" }).ok);
  assert(!parseInquiry({ email: "jan@example.com", subject: "Obraz", message: "Proszę o informacje", title: "" }).ok);
  assert(parseReservation({ reservationId: "11111111-1111-4111-8111-111111111111", email: "jan@example.com" }).ok);
  assert(!parseReservation({ reservationId: "invalid", email: "jan@example.com" }).ok);
});

Deno.test("templates escape user input", () => {
  assert(escapeHtml('<script>"x"</script>') === "&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
  const mail = contactMessage({ sender: "jan@example.com", subject: "<b>Temat</b>", message: "<img src=x onerror=alert(1)>" });
  assert(!mail.html.includes("<img"));
  assert(mail.html.includes("&lt;b&gt;Temat&lt;/b&gt;"));
});

Deno.test("buyer email uses bank details only when configured", () => {
  const base = { title: "Magpie", size: "50 × 40 cm", expiresAt: "2026-12-10T12:00:00Z", locale: "pl-PL" as const, galleryEmail: "biuro@example.com" };
  const withoutBank = buyerReservationMessage({ ...base, bank: null });
  assert(withoutBank.html.includes("Dane do przelewu prześlemy w osobnej wiadomości."));
  assert(!withoutBank.html.includes("Numer konta"));
  const withBank = buyerReservationMessage({ ...base, bank: { recipient: "Galeria", account: "12 3456", titlePrefix: "Zakup obrazu" } });
  assert(withBank.html.includes("12 3456"));
  assert(!withBank.html.includes("[numer konta"));
  assert(normalizeLocale("en-US") === "en-GB" && normalizeLocale("xx") === "pl-PL");
});

Deno.test("reservation reminder is localized and includes payment details", () => {
  const mail = reservationReminderMessage({
    title: "Magpie", size: "50 × 40 cm", expiresAt: "2026-12-10T12:00:00Z",
    locale: "pl-PL", galleryEmail: "biuro@example.com",
    bank: { recipient: "Galeria", account: "12 3456", titlePrefix: "Zakup obrazu" },
  });
  assert(mail.subject.includes("Magpie"));
  assert(mail.html.includes("12 3456"));
  assert(mail.html.includes("Magpie"));
  assert(mail.html.includes("wygasa za 3 dni"));
});

Deno.test("gallery email contains reservation identity and admin link", () => {
  const mail = galleryReservationMessage({
    title: "Magpie", size: "50 × 40 cm", buyerEmail: "jan@example.com",
    expiresAt: "2026-12-10T12:00:00Z", reservationId: "11111111-1111-4111-8111-111111111111",
    adminUrl: "https://cortez-malarz.pl/admin",
  });
  assert(mail.subject.includes("Magpie"));
  assert(mail.html.includes("jan@example.com"));
  assert(mail.html.includes("https://cortez-malarz.pl/admin"));
});

Deno.test("inquiry includes artwork link when site URL is known", () => {
  const mail = inquiryMessage({ email: "jan@example.com", subject: "Pytanie", message: "Treść", title: "Magpie", slug: "magpie" }, "https://cortez-malarz.pl");
  assert(mail.html.includes("https://cortez-malarz.pl/dziela/magpie"));
  const withoutDuplicate = inquiryMessage({ email: "jan@example.com", subject: "Magpie — 50 × 40 cm", message: "Treść", title: "Magpie", size: "50 × 40 cm" });
  assert((withoutDuplicate.html.match(/Magpie/g) ?? []).length === 1);
});

Deno.test("acknowledgment is localized, ordered and contains the original message", () => {
  const mail = acknowledgmentMessage({ sender: "jan@example.com", subject: "Pytanie", message: "Treść wiadomości", locale: "en-GB", kind: "contact" });
  assert(mail.subject === "Message received");
  assert(mail.html.includes("Treść wiadomości"));
  const inquiry = acknowledgmentMessage({ sender: "jan@example.com", subject: "Pytanie", message: "Treść", locale: "pl-PL", kind: "inquiry", title: "Magpie", size: "50 × 40 cm" });
  assert(inquiry.html.includes("Magpie"));
  assert((inquiry.html.match(/Magpie/g) ?? []).length === 1);
  assert(inquiry.html.indexOf("Magpie") < inquiry.html.indexOf("Treść"));
  assert(inquiry.html.includes("Dzieło:"));
});

Deno.test("Zoho token is reused and mail is sent with copies", async () => {
  clearZohoTokenCache();
  const calls: string[] = [];
  const sentBodies: Record<string, unknown>[] = [];
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/oauth/v2/token")) return Promise.resolve(Response.json({ access_token: "access", expires_in: 3600 }));
    if (init?.body) sentBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    return Promise.resolve(Response.json({ status: { code: 200 }, data: { messageId: "m1" } }));
  }) as typeof fetch;
  assert(await sendZohoMail(zoho, { to: "jan@example.com", cc: ["kopia@example.com"], subject: "Test", html: "<p>Test</p>" }, fetcher) === "m1");
  assert(await sendZohoMail(zoho, { to: "jan@example.com", cc: ["kopia@example.com"], subject: "Test", html: "<p>Test</p>" }, fetcher) === "m1");
  assert(sentBodies[0]?.ccAddress === "kopia@example.com");
  assert(calls.filter((url) => url.includes("/oauth/v2/token")).length === 1);
  assert(calls.filter((url) => url.includes("/api/accounts/42/messages")).length === 2);
});

Deno.test("expired Zoho token is refreshed after 401", async () => {
  clearZohoTokenCache();
  let tokens = 0;
  let sends = 0;
  const fetcher = ((input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("/oauth/v2/token")) {
      tokens++;
      return Promise.resolve(Response.json({ access_token: `token-${tokens}`, expires_in: 3600 }));
    }
    sends++;
    return Promise.resolve(sends === 1 ? new Response("", { status: 401 }) : Response.json({ status: { code: 200 }, data: { messageId: "m2" } }));
  }) as typeof fetch;
  assert(await sendZohoMail(zoho, { to: "jan@example.com", subject: "Test", html: "<p>Test</p>" }, fetcher) === "m2");
  assert(tokens === 2 && sends === 2);
});
