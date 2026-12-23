const uiClickLabels: Record<string, string> = {
  artwork_open: "Otwarcie dzieła (kafelek lub hotspot)",
  artwork_image_previous: "Galeria dzieła — poprzednie zdjęcie",
  artwork_image_next: "Galeria dzieła — następne zdjęcie",
  artwork_zoom_previous: "Powiększenie — poprzednie zdjęcie",
  artwork_zoom_next: "Powiększenie — następne zdjęcie",
  back: "Przycisk wstecz",
  back_to_top: "Powrót na górę",
  theme_toggle: "Przełącznik motywu jasny/ciemny",
  language_menu: "Menu języka i waluty",
  social_facebook: "Link do Facebooka",
  social_instagram: "Link do Instagrama",
  hero_view_works: "Strona główna — „Zobacz dzieła”",
  hero_about: "Strona główna — „Poznaj artystę”",
  home_gallery: "Strona główna — „Wybierz galerię”",
  home_catalog: "Strona główna — „Odkryj katalogi”",
  home_exhibitions: "Strona główna — „Wystawy”",
  home_about: "Strona główna — „Więcej o artyście”",
  home_order: "Strona główna — „Zamów obraz”",
  room_open: "Wejście do sali galerii",
  exhibition_open: "Otwarcie wystawy",
  nav_open: "Otwarcie menu",
  nav_close: "Zamknięcie menu",
  nav_start: "Menu — Start",
  nav_gallery: "Menu — Galeria",
  nav_works: "Menu — Dzieła",
  nav_exhibitions: "Menu — Wystawy",
  nav_about: "Menu — O artyście",
  nav_certification: "Menu — Certyfikacja",
  nav_order: "Menu — Zamów",
  nav_contact: "Menu — Kontakt",
  section_start: "Nawigacja sekcji — Start",
  section_galeria: "Nawigacja sekcji — Galeria",
  section_dziela: "Nawigacja sekcji — Dzieła",
  section_wystawy: "Nawigacja sekcji — Wystawy",
  "section_o-autorze": "Nawigacja sekcji — O autorze",
  section_certyfikacja: "Nawigacja sekcji — Certyfikacja",
  section_zamow: "Nawigacja sekcji — Zamów",
  section_kontakt: "Nawigacja sekcji — Kontakt",
};

const trafficSourceLabels: Record<string, string> = {
  direct: "Bezpośrednie",
  facebook: "Facebook",
  instagram: "Instagram",
  google: "Google",
  search: "Inne wyszukiwarki",
};

const languageLabels: Record<string, string> = {
  pl: "Polski",
  en: "Angielski",
  de: "Niemiecki",
  fr: "Francuski",
};

function humanizeKey(value: string) {
  const text = value.replace(/[-_]+/g, " ").trim();
  if (!text) return "Nieznany element";
  return text.charAt(0).toLocaleUpperCase("pl") + text.slice(1);
}

export function describeUiClick(key: string) {
  if (uiClickLabels[key]) return uiClickLabels[key];
  if (key.startsWith("nav_")) return `Menu — ${humanizeKey(key.slice(4))}`;
  if (key.startsWith("section_")) return `Nawigacja sekcji — ${humanizeKey(key.slice(8))}`;
  return humanizeKey(key);
}

export function normalizeSourceKey(value: string | null | undefined) {
  const raw = (value ?? "").trim().toLowerCase();
  if (!raw || raw === "(bezpośrednie)" || raw === "direct" || raw === "cortez-malarz.pl" || raw === "www.cortez-malarz.pl") {
    return "direct";
  }
  if (/^(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(raw)) return "facebook";
  if (/^(?:[a-z0-9-]+\.)*(?:instagram\.com|instagr\.am)$/.test(raw)) return "instagram";
  if (/^(?:[a-z0-9-]+\.)*google\.[a-z.]+$/.test(raw)) return "google";
  if (/^(?:[a-z0-9-]+\.)*(?:bing\.com|duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z.]+)$/.test(raw)) return "search";
  return raw;
}

export function trafficSourceLabel(value: string) {
  return trafficSourceLabels[value] ?? value;
}

export function cleanSourceHosts(hosts: string[]) {
  return Array.from(new Set(hosts
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host && host !== "(bezpośrednie)" && host !== "(brak)" && host !== "direct")));
}

export function trafficSourceDescription(value: string, hosts: string[]) {
  if (value === "direct") {
    return "Brak zapisanego źródła: wpisany adres, zakładka, aplikacja lub przejście wewnętrzne cortez-malarz.pl.";
  }
  const cleaned = cleanSourceHosts(hosts);
  return cleaned.length ? cleaned.join(", ") : "—";
}

export function languageLabel(code: string) {
  return languageLabels[code] ?? code.toUpperCase();
}

export function pathLabel(path: string) {
  return path === "/" ? "Strona główna (/)" : path;
}
