"use client";

import { usePathname } from "next/navigation";
import { useConsent } from "@/components/consent-provider";
import { useLocale } from "@/components/locale-provider";
import consentContent from "@/i18n/consent.json";

export function CookieSettingsButton() {
  const pathname = usePathname();
  const { openSettings } = useConsent();
  const { language } = useLocale();
  const dictionary = consentContent as Record<string, typeof consentContent.pl>;
  const copy = dictionary[language.code] ?? consentContent.pl;
  if (pathname.startsWith("/admin")) return null;
  return <button type="button" className="cookie-settings-link" onClick={openSettings}>{copy.cookieSettings}</button>;
}
