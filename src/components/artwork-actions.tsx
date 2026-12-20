"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { hasBankDetails, orderConfig } from "@/lib/order-config";
import { reserveArtworkAction } from "@/app/[locale]/dziela/actions";
import { sendInquiryAction, sendReservationEmailAction } from "@/app/mail-actions";
import { getCatalogAge, track } from "@/lib/analytics";

type ArtworkActionsProps = {
  mode: "buy" | "inquire";
  slug: string;
  title: string;
  size?: string;
};

type Reservation = {
  reservation_id: string;
  artwork_id: string;
  title: string | null;
  size: string | null;
  buyer_email: string;
  expires_at: string;
};

function mailtoUrl(to: string, subject: string, body: string, cc?: string) {
  const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}${cc ? `&cc=${encodeURIComponent(cc)}` : ""}`;
  return `mailto:${to}?${query}`;
}

export function ArtworkActions({ mode, slug, title, size }: ArtworkActionsProps) {
  const { t, language, currency } = useLocale();
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [inquiryError, setInquiryError] = useState("");
  const subject = `${title}${size ? ` — ${size}` : ""}`;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) closeDialog();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  function closeDialog() {
    if (mode === "buy" && !reservation && open) {
      track("buy_cancel", { artwork_slug: slug, stage: "form" });
    }
    setOpen(false);
    if (reservation) {
      setReservation(null);
      router.refresh();
    }
  }

  function buildReservationEmail(record: Reservation) {
    const expires = new Date(record.expires_at).toLocaleDateString(language.locale);
    const body = [
      `${t("artwork")}: ${title}${size ? ` — ${size}` : ""}`,
      `${t("reservationDeadline")}: ${expires}`,
      "",
      ...(hasBankDetails() ? [
        `${t("bankDetailsTitle")}:`,
        `${t("bankRecipient")}: ${orderConfig.bankRecipient}`,
        `${t("bankAccount")}: ${orderConfig.bankAccount}`,
        `${t("transferTitle")}: ${orderConfig.transferTitlePrefix} — ${title}`,
      ] : [t("paymentDetailsLater")]),
      "",
      orderConfig.shippingInfo,
      "",
      `${t("buyerEmail")}: ${record.buyer_email}`,
    ].join("\n");
    return mailtoUrl(orderConfig.galleryEmail, `${t("buyArtwork")}: ${subject}`, body, record.buyer_email);
  }

  async function confirmPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    track("reservation_submit", { artwork_slug: slug });
    const result = await reserveArtworkAction(slug, email, language.locale, currency);
    setBusy(false);
    if (!result.ok) {
      track("reservation_error", { artwork_slug: slug, error_code: result.error.slice(0, 160) });
      setError(`${t("reservationError")} ${result.error}`);
      return;
    }
    track("reservation_success", { artwork_slug: slug });
    const nextReservation = result.reservation as Reservation;
    setReservation(nextReservation);
    setEmailStatus("sending");
    const mail = await sendReservationEmailAction({ reservationId: nextReservation.reservation_id, email: nextReservation.buyer_email, locale: language.locale });
    setEmailStatus(mail.ok ? "sent" : "error");
  }

  async function sendInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setInquiryError("");
    setEmailStatus("sending");
    track("inquiry_submit", { artwork_slug: slug });
    const result = await sendInquiryAction({ email, subject, message, title, size, slug, locale: language.locale });
    setBusy(false);
    if (!result.ok) {
      const generic = ["invalid_inquiry", "mail_failed", "mail_delivery_failed", "mail_not_configured", "payload_too_large", "unknown_kind"].includes(result.error);
      setInquiryError(result.error === "rate_limited" ? t("inquiryRateLimited") : generic ? t("inquiryEmailError") : result.error);
      setEmailStatus("error");
      return;
    }
    setEmailStatus("sent");
  }

  function openAction() {
    setError("");
    setMessage("");
    setInquiryError("");
    setEmailStatus("idle");
    track(mode === "buy" ? "buy_open" : "inquiry_open", {
      artwork_slug: slug,
      ...(mode === "buy" ? { session_catalog_age_ms: getCatalogAge() } : {}),
    });
    setOpen(true);
  }

  return (
    <>
      <button type="button" className="button" onClick={openAction}>{t(mode === "buy" ? "buyArtwork" : "inquireArtwork")}</button>
      {open ? <div className="order-modal" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) closeDialog(); }}>
        <div className="order-modal-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          {mode === "buy" ? (
            reservation ? <>
              <h2 id={titleId}>{t("reservationSuccess")}</h2>
              <p>{t("reservationDeadline")}: <strong>{new Date(reservation.expires_at).toLocaleString(language.locale)}</strong></p>
              {hasBankDetails() ? <div className="order-bank-details">
                <h3>{t("bankDetailsTitle")}</h3>
                <p><span>{t("bankRecipient")}</span><strong>{orderConfig.bankRecipient}</strong></p>
                <p><span>{t("bankAccount")}</span><strong>{orderConfig.bankAccount}</strong></p>
                <p><span>{t("transferTitle")}</span><strong>{orderConfig.transferTitlePrefix} — {title}</strong></p>
              </div> : <p className="order-modal-note">{t("paymentDetailsLater")}</p>}
              <p className="order-modal-note" role="status">
                {emailStatus === "sending" ? t("emailAutomaticNote") : emailStatus === "sent" ? t("reservationEmailSent") : emailStatus === "error" ? t("reservationEmailError") : t("emailAutomaticNote")}
              </p>
              <div className="order-modal-actions">
                <button type="button" className="button" onClick={() => { window.location.href = buildReservationEmail(reservation); }}>{t("emailFallback")}</button>
                <button type="button" className="button button-secondary" onClick={closeDialog}>{t("close")}</button>
              </div>
            </> : <>
              <h2 id={titleId}>{t("buyConfirmTitle")}</h2>
              <p>{t("buyConfirmText")}</p>
              <form className="order-modal-form" onSubmit={confirmPurchase}>
                <label className="contact-form-field"><span>{t("buyerEmail")}</span><input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                {error ? <p className="admin-error" role="alert">{error}</p> : null}
                <p className="order-modal-note">{t("emailAutomaticNote")}</p>
                <div className="order-modal-actions">
                  <button type="submit" className="button" disabled={busy}>{busy ? "…" : t("confirmBuy")}</button>
                  <button type="button" className="button button-secondary" disabled={busy} onClick={closeDialog}>{t("cancel")}</button>
                </div>
              </form>
            </>
          ) : emailStatus === "sent" ? <>
            <h2 id={titleId}>{t("contactSent")}</h2>
            <div className="order-modal-actions is-centered">
              <button type="button" className="button" onClick={closeDialog}>{t("close")}</button>
            </div>
          </> : <>
            <h2 id={titleId}>{t("inquiryTitle")}</h2>
            <form className="order-modal-form" onSubmit={sendInquiry}>
              <label className="contact-form-field"><span>{t("buyerEmail")}</span><input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label className="contact-form-field"><span>{t("contactSubject")}</span><input type="text" required defaultValue={subject} /></label>
              <label className="contact-form-field"><span>{t("contactMessage")}</span><textarea rows={5} required value={message} onChange={(event) => setMessage(event.target.value)} /></label>
              <p className="order-modal-note" role="status" aria-live="polite">
                {emailStatus === "sending" ? t("contactSending") : emailStatus === "error" ? (inquiryError || t("inquiryEmailError")) : t("emailAutomaticNote")}
              </p>
              <div className="order-modal-actions">
                <button type="submit" className="button" disabled={busy || emailStatus === "sending"}>
                  {emailStatus === "sending" ? <><span className="button-spinner" aria-hidden="true" /> {t("contactSending")}</> : t("sendInquiry")}
                </button>
                <button type="button" className="button button-secondary" disabled={emailStatus === "sending"} onClick={closeDialog}>{t("cancel")}</button>
              </div>
            </form>
          </>}
        </div>
      </div> : null}
    </>
  );
}
