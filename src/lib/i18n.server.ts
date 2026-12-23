import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicSupabaseClient } from "@/lib/supabase/public";
import { getLanguage, getMessages, languages, type Currency } from "@/lib/i18n";
import { getDefaultCurrency, sortCurrencies } from "@/lib/locale-values";
import { buildSeoMetadata, type SeoMetadataOptions, type SeoPageKey } from "@/lib/seo";

const getCurrencySettings = unstable_cache(
  async () => {
    let currencies: Currency[] = [
      { code: "PLN", name: "Złoty polski", format_locale: "pl-PL", symbol_position: "locale", max_fraction_digits: 0 },
      { code: "GBP", name: "Funt brytyjski", format_locale: "en-GB", symbol_position: "locale", max_fraction_digits: 2 },
      { code: "EUR", name: "Euro", format_locale: "pl-PL", symbol_position: "locale", max_fraction_digits: 2 },
      { code: "USD", name: "US dollar", format_locale: "pl-PL", symbol_position: "after_no_space", max_fraction_digits: 2 },
    ];
    const defaults: Record<string, string> = Object.fromEntries(languages.map((item) => [item.code, item.defaultCurrency]));
    try {
      const supabase = createPublicSupabaseClient();
      const [currencyResult, defaultResult] = await Promise.all([
        supabase.from("currencies").select("*").order("code"),
        supabase.from("language_currencies").select("language_code,currency_code"),
      ]);
      if (!currencyResult.error && currencyResult.data?.length) currencies = sortCurrencies(currencyResult.data);
      if (!defaultResult.error) for (const item of defaultResult.data ?? []) defaults[item.language_code] = item.currency_code;
    } catch {
      // Static pages remain available when Supabase is not configured.
    }
    return { currencies, defaults };
  },
  ["currency-settings-v1"],
  { revalidate: 3600, tags: ["currencies"] },
);

// Public pages are rendered and cached per URL and locale. They must not read
// cookies or request headers here: the selected currency is applied client-side
// so it never invalidates the whole cached HTML document.
export const getRequestPreferences = cache(async (localeCode: string) => {
  const language = getLanguage(localeCode);
  const { currencies, defaults } = await getCurrencySettings();
  const currency = getDefaultCurrency(language, currencies, defaults) ?? "PLN";
  return { language, currency, currencies, defaults, messages: getMessages(language.code) };
});

export async function getLocalizedMetadata(localeCode: string, page: SeoPageKey, options?: SeoMetadataOptions) {
  return buildSeoMetadata(getLanguage(localeCode).code, page, options);
}
