import { languages } from "@/lib/i18n";

export const defaultLocale = "pl";
export const supportedLocales = languages.map((language) => language.code);

export function isSupportedLocale(value: string | undefined | null): value is string {
  return Boolean(value && supportedLocales.includes(value));
}

export function stripLocalePrefix(pathname: string) {
  const segments = pathname.split("/");
  const first = segments[1];
  if (!isSupportedLocale(first)) return pathname;
  const rest = `/${segments.slice(2).join("/")}`;
  return rest === "/" ? "/" : rest.replace(/\/+$/, "") || "/";
}

export function localeFromPathname(pathname: string) {
  const first = pathname.split("/")[1];
  return isSupportedLocale(first) ? first : defaultLocale;
}

export function localizedPath(href: string, locale: string) {
  if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href) || href.startsWith("#")) return href;
  const [withoutHash, hash] = href.split("#");
  const [pathPart, query] = withoutHash.split("?");
  const pathname = pathPart.startsWith("/") ? pathPart : `/${pathPart}`;
  const basePath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  let localized = basePath;
  if (locale !== defaultLocale) localized = basePath === "/" ? `/${locale}` : `/${locale}${basePath}`;
  const withQuery = query !== undefined ? `${localized}?${query}` : localized;
  return hash !== undefined ? `${withQuery}#${hash}` : withQuery;
}
