export type MailLocale = "pl-PL" | "en-GB" | "de-DE" | "fr-FR";

export type ContactPayload = { sender: string; subject: string; message: string; locale?: MailLocale };
export type InquiryPayload = { email: string; subject: string; message: string; title: string; size?: string; slug?: string; locale?: MailLocale };
export type BankDetails = { recipient: string; account: string; titlePrefix: string };

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
}
export function isEmail(value: string): boolean {
  return emailPattern.test(value);
}
export function isUuid(value: string): boolean {
  return uuidPattern.test(value);
}
export function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
export function normalizeLocale(value: unknown): MailLocale {
  const prefix = typeof value === "string" ? value.slice(0, 2).toLowerCase() : "pl";
  return prefix === "en" ? "en-GB" : prefix === "de" ? "de-DE" : prefix === "fr" ? "fr-FR" : "pl-PL";
}
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] ?? char));
}
export function textHtml(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br>");
}
export function formatDeadline(value: string, locale: MailLocale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(value));
}

export function parseContact(input: unknown): { ok: true; value: ContactPayload } | { ok: false; error: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  const value = {
    sender: normalizeEmail(body.sender),
    subject: cleanText(body.subject, 200).replace(/[\r\n]+/g, " "),
    message: cleanText(body.message, 5000),
    locale: normalizeLocale(body.locale),
  };
  if (!isEmail(value.sender) || value.subject.length < 3 || value.message.length < 10) return { ok: false, error: "invalid_contact" };
  return { ok: true, value };
}

export function parseInquiry(input: unknown): { ok: true; value: InquiryPayload } | { ok: false; error: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  const value = {
    email: normalizeEmail(body.email),
    subject: cleanText(body.subject, 200).replace(/[\r\n]+/g, " "),
    message: cleanText(body.message, 5000),
    title: cleanText(body.title, 200).replace(/[\r\n]+/g, " "),
    size: cleanText(body.size, 100) || undefined,
    slug: cleanText(body.slug, 160) || undefined,
    locale: normalizeLocale(body.locale),
  };
  if (!isEmail(value.email) || value.subject.length < 3 || value.message.length < 5 || !value.title) return { ok: false, error: "invalid_inquiry" };
  return { ok: true, value };
}

export function parseReservation(input: unknown): { ok: true; reservationId: string; email: string; locale: MailLocale } | { ok: false; error: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  const reservationId = cleanText(body.reservationId, 36);
  const email = normalizeEmail(body.email);
  if (!isUuid(reservationId) || !isEmail(email)) return { ok: false, error: "invalid_reservation" };
  return { ok: true, reservationId, email, locale: normalizeLocale(body.locale) };
}

export function contactMessage(values: ContactPayload): { subject: string; html: string } {
  return {
    subject: `[Kontakt] ${values.subject}`,
    html: `<h1>Nowa wiadomość z formularza kontaktowego</h1>
<p><strong>Od:</strong> ${escapeHtml(values.sender)}</p>
<p><strong>Temat:</strong> ${escapeHtml(values.subject)}</p>
<p><strong>Odpowiedz na:</strong> <a href="mailto:${escapeHtml(values.sender)}">${escapeHtml(values.sender)}</a></p>
<hr>
<p>${textHtml(values.message)}</p>`,
  };
}

export function inquiryMessage(values: InquiryPayload, siteUrl?: string): { subject: string; html: string } {
  const artwork = `${values.title}${values.size ? ` — ${values.size}` : ""}`;
  const link = siteUrl && values.slug ? `<p><strong>Dzieło:</strong> <a href="${escapeHtml(new URL(`/dziela/${encodeURIComponent(values.slug)}`, siteUrl).toString())}">${escapeHtml(artwork)}</a></p>` : `<p><strong>Dzieło:</strong> ${escapeHtml(artwork)}</p>`;
  const subjectLine = values.subject.trim().toLocaleLowerCase("pl") === artwork.trim().toLocaleLowerCase("pl")
    ? ""
    : `<p><strong>Temat:</strong> ${escapeHtml(values.subject)}</p>`;
  return {
    subject: `[Zapytanie] ${values.title}`,
    html: `<h1>Zapytanie o obraz</h1>
${link}
<p><strong>Od:</strong> ${escapeHtml(values.email)}</p>
${subjectLine}
<hr>
<p>${textHtml(values.message)}</p>`,
  };
}

const buyerCopy: Record<MailLocale, Record<string, string>> = {
  "pl-PL": {
    intro: "Dziękujemy za rezerwację obrazu. Rezerwacja została zapisana.",
    artwork: "Obraz", deadline: "Rezerwacja jest ważna do", bankTitle: "Dane do przelewu",
    recipient: "Odbiorca", account: "Numer konta", transfer: "Tytuł przelewu",
    later: "Dane do przelewu prześlemy w osobnej wiadomości.",
    shipping: "Informacje o wysyłce przekażemy wraz z potwierdzeniem płatności.",
    contact: "W razie pytań prosimy o kontakt:", closing: "Galeria Corteza",
  },
  "en-GB": {
    intro: "Thank you for reserving the artwork. Your reservation has been saved.",
    artwork: "Artwork", deadline: "The reservation is valid until", bankTitle: "Bank transfer details",
    recipient: "Recipient", account: "Account number", transfer: "Transfer title",
    later: "We will send the bank transfer details in a separate message.",
    shipping: "We will provide shipping information together with the payment confirmation.",
    contact: "If you have any questions, please contact us:", closing: "Cortez Gallery",
  },
  "de-DE": {
    intro: "Vielen Dank für Ihre Reservierung. Die Reservierung wurde gespeichert.",
    artwork: "Werk", deadline: "Die Reservierung gilt bis", bankTitle: "Bankverbindung",
    recipient: "Empfänger", account: "Kontonummer", transfer: "Verwendungszweck",
    later: "Die Bankverbindung senden wir in einer separaten Nachricht.",
    shipping: "Die Versandinformationen senden wir zusammen mit der Zahlungsbestätigung.",
    contact: "Bei Fragen kontaktieren Sie uns bitte:", closing: "Galerie Cortez",
  },
  "fr-FR": {
    intro: "Merci d’avoir réservé l’œuvre. La réservation a été enregistrée.",
    artwork: "Œuvre", deadline: "La réservation est valable jusqu’au", bankTitle: "Coordonnées bancaires",
    recipient: "Bénéficiaire", account: "Numéro de compte", transfer: "Libellé du virement",
    later: "Nous vous enverrons les coordonnées bancaires dans un message séparé.",
    shipping: "Nous vous communiquerons les informations de livraison avec la confirmation du paiement.",
    contact: "Pour toute question, contactez-nous :", closing: "Galerie Cortez",
  },
};

const reminderCopy: Record<MailLocale, { subject: string; intro: string }> = {
  "pl-PL": { subject: "Przypomnienie o rezerwacji", intro: "Przypominamy, że rezerwacja obrazu wygasa za 3 dni. Jeśli chcesz sfinalizować zakup, opłać rezerwację przed terminem." },
  "en-GB": { subject: "Reservation reminder", intro: "This is a reminder that your artwork reservation expires in 3 days. If you would like to complete the purchase, please pay before the deadline." },
  "de-DE": { subject: "Erinnerung an die Reservierung", intro: "Wir erinnern Sie daran, dass Ihre Reservierung in 3 Tagen abläuft. Wenn Sie den Kauf abschließen möchten, zahlen Sie bitte vor Ablauf der Frist." },
  "fr-FR": { subject: "Rappel de réservation", intro: "Nous vous rappelons que votre réservation expire dans 3 jours. Si vous souhaitez finaliser l’achat, merci d’effectuer le paiement avant la date limite." },
};

export function reservationReminderMessage(input: {
  title: string; size?: string | null; expiresAt: string; locale: MailLocale;
  galleryEmail: string; bank: BankDetails | null;
}): { subject: string; html: string } {
  const copy = buyerCopy[input.locale];
  const reminder = reminderCopy[input.locale];
  const artwork = `${input.title}${input.size ? ` — ${input.size}` : ""}`;
  const bank = input.bank
    ? `<h2>${copy.bankTitle}</h2><p><strong>${copy.recipient}:</strong> ${escapeHtml(input.bank.recipient)}</p>
<p><strong>${copy.account}:</strong> ${escapeHtml(input.bank.account)}</p>
<p><strong>${copy.transfer}:</strong> ${escapeHtml(`${input.bank.titlePrefix} — ${input.title}`)}</p>`
    : `<p><strong>${copy.later}</strong></p>`;
  return {
    subject: `${reminder.subject}: ${input.title}`,
    html: `<h1>${reminder.subject}</h1>
<p>${reminder.intro}</p>
<p><strong>${copy.artwork}:</strong> ${escapeHtml(artwork)}</p>
<p><strong>${copy.deadline}:</strong> ${escapeHtml(formatDeadline(input.expiresAt, input.locale))}</p>
${bank}
<p>${copy.contact} <a href="mailto:${escapeHtml(input.galleryEmail)}">${escapeHtml(input.galleryEmail)}</a></p>
<p>${copy.closing}</p>`,
  };
}

export function buyerReservationMessage(input: {
  title: string; size?: string | null; expiresAt: string; locale: MailLocale;
  galleryEmail: string; bank: BankDetails | null;
}): { subject: string; html: string } {
  const copy = buyerCopy[input.locale];
  const artwork = `${input.title}${input.size ? ` — ${input.size}` : ""}`;
  const bank = input.bank
    ? `<h2>${copy.bankTitle}</h2><p><strong>${copy.recipient}:</strong> ${escapeHtml(input.bank.recipient)}</p>
<p><strong>${copy.account}:</strong> ${escapeHtml(input.bank.account)}</p>
<p><strong>${copy.transfer}:</strong> ${escapeHtml(`${input.bank.titlePrefix} — ${input.title}`)}</p>`
    : `<p><strong>${copy.later}</strong></p>`;
  return {
    subject: `${copy.artwork}: ${input.title}`,
    html: `<h1>${copy.artwork}: ${escapeHtml(input.title)}</h1>
<p>${copy.intro}</p>
<p><strong>${copy.artwork}:</strong> ${escapeHtml(artwork)}</p>
<p><strong>${copy.deadline}:</strong> ${escapeHtml(formatDeadline(input.expiresAt, input.locale))}</p>
${bank}
<p>${copy.shipping}</p>
<p>${copy.contact} <a href="mailto:${escapeHtml(input.galleryEmail)}">${escapeHtml(input.galleryEmail)}</a></p>
<p>${copy.closing}</p>`,
  };
}

const acknowledgmentCopy: Record<MailLocale, { subject: string; intro: string; copy: string; artwork: string; closing: string }> = {
  "pl-PL": { subject: "Potwierdzenie otrzymania wiadomości", intro: "Dziękujemy za wiadomość. Otrzymaliśmy ją i odpowiemy najszybciej, jak to możliwe.", copy: "Treść wiadomości:", artwork: "Dzieło", closing: "www.cortez-malarz.pl" },
  "en-GB": { subject: "Message received", intro: "Thank you for your message. We have received it and will reply as soon as possible.", copy: "Your message:", artwork: "Artwork", closing: "www.cortez-malarz.pl" },
  "de-DE": { subject: "Nachricht erhalten", intro: "Vielen Dank für Ihre Nachricht. Wir haben sie erhalten und antworten so schnell wie möglich.", copy: "Ihre Nachricht:", artwork: "Werk", closing: "www.cortez-malarz.pl" },
  "fr-FR": { subject: "Message reçu", intro: "Merci pour votre message. Nous l’avons bien reçu et vous répondrons dès que possible.", copy: "Votre message :", artwork: "Œuvre", closing: "www.cortez-malarz.pl" },
};

export function acknowledgmentMessage(input: {
  sender: string; subject: string; message: string; locale?: MailLocale;
  kind: "contact" | "inquiry"; title?: string; size?: string | null;
}): { subject: string; html: string } {
  const copy = acknowledgmentCopy[input.locale ?? "pl-PL"];
  const artwork = input.kind === "inquiry" && input.title
    ? `<p><strong>${copy.artwork}:</strong> ${escapeHtml(input.title)}${input.size ? ` — ${escapeHtml(input.size)}` : ""}</p>`
    : "";
  return {
    subject: copy.subject,
    html: `<h1>${copy.subject}</h1>
<p>${copy.intro}</p>
${artwork}
<p><strong>${copy.copy}</strong></p>
<p>${textHtml(input.message)}</p>
<p>${copy.closing}</p>`,
  };
}

export function galleryReservationMessage(input: {
  title: string; size?: string | null; buyerEmail: string; expiresAt: string;
  reservationId: string; adminUrl?: string;
}): { subject: string; html: string } {
  const admin = input.adminUrl ? `<p><a href="${escapeHtml(input.adminUrl)}">Otwórz panel administracyjny</a></p>` : "";
  return {
    subject: `Nowa rezerwacja: ${input.title}`,
    html: `<h1>Nowa rezerwacja obrazu</h1>
<p><strong>Obraz:</strong> ${escapeHtml(input.title)}${input.size ? ` — ${escapeHtml(input.size)}` : ""}</p>
<p><strong>Kupujący:</strong> <a href="mailto:${escapeHtml(input.buyerEmail)}">${escapeHtml(input.buyerEmail)}</a></p>
<p><strong>Ważna do:</strong> ${escapeHtml(formatDeadline(input.expiresAt, "pl-PL"))}</p>
<p><strong>ID rezerwacji:</strong> ${escapeHtml(input.reservationId)}</p>
${admin}`,
  };
}
