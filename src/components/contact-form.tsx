"use client";

import { useState, type FormEvent } from "react";
import { sendContactMessageAction } from "@/app/mail-actions";
import { useLocale } from "@/components/locale-provider";
import { track } from "@/lib/analytics";

type ContactFormLabels = {
  sender: string;
  subject: string;
  message: string;
  send: string;
  opening: string;
  sending: string;
  sent: string;
  error: string;
};

export function ContactForm({ email, labels }: { email: string; labels: ContactFormLabels }) {
  const { language } = useLocale();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    track("select_content", { element_key: "contact_submit" });
    setStatus("sending");
    const result = await sendContactMessageAction({
      sender: String(data.get("sender") ?? "").trim(),
      subject: String(data.get("subject") ?? "").trim(),
      message: String(data.get("message") ?? "").trim(),
      website: String(data.get("website") ?? "").trim(),
      locale: language.locale,
    });
    if (result.ok) {
      form.reset();
      setStatus("sent");
    } else {
      setStatus("error");
    }
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <label className="contact-form-field">
        <span>{labels.sender}</span>
        <input type="email" name="sender" autoComplete="email" required />
      </label>
      <label className="contact-form-field">
        <span>{labels.subject}</span>
        <input type="text" name="subject" autoComplete="off" required />
      </label>
      <label className="contact-form-field">
        <span>{labels.message}</span>
        <textarea name="message" rows={4} required minLength={10} maxLength={5000} />
      </label>
      <div className="contact-honeypot" aria-hidden="true">
        <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <button type="submit" className="button" disabled={status === "sending"}>
        {status === "sending" ? labels.sending : labels.send}
      </button>
      {status === "sent" ? <p className="contact-form-status" role="status" aria-live="polite">{labels.sent}</p> : null}
      {status === "error" ? <p className="contact-form-status contact-form-error" role="alert">{labels.error} <a href={`mailto:${email}`}>{email}</a></p> : null}
    </form>
  );
}
