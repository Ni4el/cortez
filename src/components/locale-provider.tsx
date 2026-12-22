"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getLanguage, getMessages, languages, translate, type Currency, type Language } from "@/lib/i18n";
import { getDefaultCurrency } from "@/lib/locale-values";
import { localeFromPathname, localizedPath, stripLocalePrefix } from "@/lib/locale-routing";
import { track } from "@/lib/analytics";

type LocaleContextValue = {
  language: Language;
  currency: string;
  currencies: Currency[];
  defaults: Record<string, string>;
  t: (key: string) => string;
  selectLanguage: (code: string) => void;
  selectCurrency: (code: string) => void;
};
const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children, language, currency, currencies, defaults }: {
  children: ReactNode; language: Language; currency: string; currencies: Currency[]; defaults: Record<string, string>;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  // The URL is the source of truth for the locale. RootLayout is not re-rendered
  // on client-side navigation, so deriving the language from the pathname keeps
  // every client component in sync immediately after a soft navigation.
  const activeLanguage = useMemo(
    () => (pathname === "/admin" || pathname.startsWith("/admin/") ? language : getLanguage(localeFromPathname(pathname))),
    [pathname, language],
  );
  const messages = useMemo(() => getMessages(activeLanguage.code), [activeLanguage.code]);
  // Keep the selected currency in sync immediately after a language switch,
  // even though the root layout props are updated only after a server refresh.
  const [currencyOverride, setCurrencyOverride] = useState<{ base: string; value: string } | null>(null);
  const activeCurrency = currencyOverride && currencyOverride.base === currency ? currencyOverride.value : currency;

  useEffect(() => {
    document.documentElement.lang = activeLanguage.code;
  }, [activeLanguage.code]);

  function setCookie(name: string, value: string) {
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }
  function selectLanguage(code: string) {
    const selected = languages.find((item) => item.code === code);
    if (!selected) return;
    if (selected.code === activeLanguage.code) return;
    track("language_change", { from_language: activeLanguage.code, to_language: selected.code });
    const fallback = getDefaultCurrency(selected, currencies, defaults);
    setCookie("language", selected.code);
    if (fallback) {
      setCookie("currency", fallback);
      setCurrencyOverride({ base: currency, value: fallback });
    }
    const currentPath = typeof window !== "undefined" ? window.location.pathname : "/";
    const nextPath = localizedPath(stripLocalePrefix(currentPath), selected.code);
    const suffix = typeof window !== "undefined" ? `${window.location.search}${window.location.hash}` : "";
    router.push(`${nextPath}${suffix}`);
  }
  function selectCurrency(code: string) {
    if (!currencies.some((item) => item.code === code)) return;
    if (code === activeCurrency) return;
    track("currency_change", { from_currency: activeCurrency, to_currency: code });
    setCookie("currency", code);
    setCurrencyOverride({ base: currency, value: code });
    router.refresh();
  }
  return <LocaleContext.Provider value={{ language: activeLanguage, currency: activeCurrency, currencies, defaults, t: (key) => translate(messages, key), selectLanguage, selectCurrency }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("LocaleProvider is required");
  return context;
}
