"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocale } from "@/components/locale-provider";
import { localizedPath } from "@/lib/locale-routing";
import consentContent from "@/i18n/consent.json";
import { clearAnalyticsSession, getAnalyticsSessionKey, setAnalyticsConsentState } from "@/lib/analytics";
import { deleteAnalyticsData, exportAnalyticsData, getConsentId, recordConsent, withdrawAnalytics } from "@/lib/consent-client";

type StoredConsent = {
  version: number;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
};

type ConsentContextValue = {
  analyticsConsent: "unknown" | "granted" | "denied";
  openSettings: () => void;
};

const CONSENT_VERSION = 1;
const CONSENT_KEY = "cortez_consent_v1";
const ConsentContext = createContext<ConsentContextValue | null>(null);

function readStoredConsent(): StoredConsent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredConsent>;
    if (parsed.version !== CONSENT_VERSION || typeof parsed.analytics !== "boolean" || typeof parsed.marketing !== "boolean") return null;
    return {
      version: CONSENT_VERSION,
      analytics: parsed.analytics,
      marketing: parsed.marketing,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { language } = useLocale();
  const copy = useMemo(() => {
    const dictionary = consentContent as Record<string, typeof consentContent.pl>;
    return dictionary[language.code] ?? consentContent.pl;
  }, [language.code]);
  const [consent, setConsent] = useState<StoredConsent | null>(() => readStoredConsent());
  const [consentId, setConsentId] = useState("");
  const [ready, setReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftAnalytics, setDraftAnalytics] = useState(false);
  const [privacyMessage, setPrivacyMessage] = useState("");

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setReady(true);
    setConsentId(getConsentId());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  async function persist(analytics: boolean) {
    const previousAnalytics = consent?.analytics ?? false;
    const currentConsentId = getConsentId();
    const stored: StoredConsent = {
      version: CONSENT_VERSION,
      analytics,
      marketing: false,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify(stored));
    } catch {}
    setConsent(stored);
    setSettingsOpen(false);
    setPrivacyMessage("");
    setAnalyticsConsentState(analytics ? "granted" : "denied");
    setConsentId(currentConsentId);

    if (analytics) {
      void recordConsent({ consentId: currentConsentId, analytics: true, language: language.code });
    } else if (previousAnalytics) {
      const result = await withdrawAnalytics({
        consentId: currentConsentId,
        sessionKey: getAnalyticsSessionKey(),
        language: language.code,
      });
      clearAnalyticsSession();
      if (!result) setPrivacyMessage(copy.deleteError);
    } else {
      void recordConsent({ consentId: currentConsentId, analytics: false, language: language.code });
    }
  }

  function acceptAll() {
    void persist(true);
  }

  function rejectAll() {
    void persist(false);
  }

  function openSettings() {
    setDraftAnalytics(consent?.analytics ?? false);
    setSettingsOpen(true);
    setReady(true);
  }

  function saveSettings() {
    void persist(draftAnalytics);
  }

  async function exportData() {
    const data = await exportAnalyticsData({
      consentId: getConsentId(),
      sessionKey: getAnalyticsSessionKey(),
    });
    if (!data) {
      setPrivacyMessage(copy.exportError);
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cortez-analytics-${getConsentId()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function deleteData() {
    if (!window.confirm(copy.deleteConfirm)) return;
    const result = await deleteAnalyticsData({
      consentId: getConsentId(),
      sessionKey: getAnalyticsSessionKey(),
      language: language.code,
    });
    if (!result) {
      setPrivacyMessage(copy.deleteError);
      return;
    }
    clearAnalyticsSession();
    setPrivacyMessage(copy.deleteSuccess);
  }

  const analyticsConsent: ConsentContextValue["analyticsConsent"] = consent
    ? consent.analytics ? "granted" : "denied"
    : "unknown";
  const showBanner = ready && !pathname.startsWith("/admin") && (consent == null || settingsOpen);

  return (
    <ConsentContext.Provider value={{ analyticsConsent, openSettings }}>
      {children}
      {showBanner ? <aside className="cookie-banner" role="dialog" aria-labelledby="cookie-banner-title">
        <div>
          <h2 id="cookie-banner-title">{settingsOpen ? copy.settingsTitle : copy.title}</h2>
          <p>{copy.text}</p>
          {settingsOpen ? <div className="cookie-categories">
            <label className="cookie-category">
              <input type="checkbox" checked disabled />
              <span><strong>{copy.necessary}</strong><small>{copy.necessaryDescription}</small></span>
            </label>
            <label className="cookie-category">
              <input type="checkbox" checked={draftAnalytics} onChange={(event) => setDraftAnalytics(event.target.checked)} />
              <span><strong>{copy.analytics}</strong><small>{copy.analyticsDescription}</small></span>
            </label>
          </div> : null}
          {settingsOpen ? <div className="cookie-privacy-actions">
            <p className="admin-help">{copy.consentId}: <code>{consentId || "—"}</code></p>
            <div className="admin-form-actions">
              <button type="button" className="admin-button" onClick={() => void exportData()}>{copy.exportData}</button>
              <button type="button" className="admin-button admin-danger" onClick={() => void deleteData()}>{copy.deleteData}</button>
            </div>
            {privacyMessage ? <p className="admin-help" role="status">{privacyMessage}</p> : null}
          </div> : null}
          <p><Link className="text-link" href={localizedPath("/zamow/polityka-prywatnosci#cookies", language.code)}>{copy.privacy}</Link></p>
        </div>
        <div className="cookie-banner-actions">
          {settingsOpen ? <>
            <button type="button" className="button" onClick={saveSettings}>{copy.save}</button>
            <button type="button" className="button button-secondary" onClick={() => setSettingsOpen(false)}>{copy.close}</button>
          </> : <>
            <button type="button" className="button" onClick={acceptAll}>{copy.acceptAll}</button>
            <button type="button" className="button button-secondary" onClick={rejectAll}>{copy.rejectAll}</button>
            <button type="button" className="admin-button" onClick={openSettings}>{copy.settings}</button>
          </>}
        </div>
      </aside> : null}
    </ConsentContext.Provider>
  );
}

export function useConsent() {
  const context = useContext(ConsentContext);
  if (!context) throw new Error("ConsentProvider is required");
  return context;
}
