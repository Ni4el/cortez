"use client";

import { useState, type FormEvent } from "react";

type ContactFormLabels = {
  sender: string;
  subject: string;
  message: string;
  send: string;
  opening: string;
};

export function ContactForm({ email, labels }: { email: string; labels: ContactFormLabels }) {
  const [status, setStatus] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const sender = String(data.get("sender") ?? "").trim();
    const subject = String(data.get("subject") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    const body = `${labels.sender}: ${sender}\n\n${message}`;
    const mailto = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setStatus(labels.opening);
    window.location.href = mailto;
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <div className="contact-form-row">
        <label className="contact-form-field">
          <span>{labels.sender}</span>
          <input type="email" name="sender" autoComplete="email" required />
        </label>
        <label className="contact-form-field">
          <span>{labels.subject}</span>
          <input type="text" name="subject" autoComplete="off" required />
        </label>
      </div>
      <label className="contact-form-field">
        <span>{labels.message}</span>
        <textarea name="message" rows={4} required />
      </label>
      <button type="submit" className="button">{labels.send}</button>
      {status ? <p className="contact-form-status" role="status" aria-live="polite">{status}</p> : null}
    </form>
  );
}
