"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { languages } from "@/lib/i18n";
import { localizedPath, stripLocalePrefix } from "@/lib/locale-routing";

export function LanguageToggle() {
  const { language, currency, currencies, t, selectLanguage, selectCurrency } = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const basePath = stripLocalePrefix(pathname || "/");
  return (
    <div className={`language-picker${open ? " is-open" : ""}`} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="language-current" data-analytics="language_menu" aria-label={t("languageCurrency")} aria-expanded={open} aria-controls="language-options" onClick={() => setOpen((value) => !value)}>{language.code.toUpperCase()}</button>
      <div className="language-options" id="language-options">
        <div className="language-column" role="group" aria-label={t("language")}>
          <span>{t("language")}</span>
          {languages.map((item) => (
            <Link
              key={item.code}
              href={localizedPath(basePath, item.code)}
              hrefLang={item.code}
              aria-current={language.code === item.code ? "true" : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                event.preventDefault();
                selectLanguage(item.code);
                setOpen(false);
              }}
            >
              {item.code.toUpperCase()} <small>{item.name}</small>
            </Link>
          ))}
        </div>
        <div className="language-column" role="group" aria-label={t("currency")}>
          <span>{t("currency")}</span>
          {currencies.map((item) => <button type="button" key={item.code} aria-pressed={currency === item.code} onClick={() => { selectCurrency(item.code); setOpen(false); }}>{item.code}</button>)}
        </div>
      </div>
    </div>
  );
}
