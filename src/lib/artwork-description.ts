import type { Artwork } from "@/lib/catalog";

type Translate = (key: string) => string;

const tagTranslations: Record<string, Record<string, string>> = {
  pl: {
    "martwa natura": "martwa natura",
    "pejzaż": "pejzaż",
    "mężczyzna": "mężczyzna",
    "portret": "portret",
    "autorskie": "autorskie",
    "żyd": "tematyka żydowska",
    "kobieta": "kobieta",
    "drzewo": "drzewo",
    "pieniądze": "pieniądze",
    "architektura": "architektura",
    "zwierzęta": "zwierzęta",
    "surrealizm": "surrealizm",
    "woda": "woda",
    "fantasy": "fantasy",
    "koń": "koń",
    "żołnierz": "żołnierz",
    "orientalny": "orientalny",
    "broń": "broń",
    "kwiaty": "kwiaty",
    "książka": "książka",
    "pies": "pies",
    "wóz": "wóz",
    "walka": "walka",
    "pejzaż górski": "pejzaż górski",
    "józef brandt": "Józef Brandt",
    "dziewczynka": "dziewczynka",
    "van dyck": "Van Dyck",
    "ptak": "ptak",
    "chłopiec": "chłopiec",
    "ogień": "ogień",
    "krowa": "krowa",
    "akt": "akt",
    "dziecko": "dziecko",
    "morze": "morze",
    "zima": "zima",
    "wieś": "wieś",
    "pole": "pole",
    "szlachcic": "szlachcic",
  },
  en: {
    "martwa natura": "still life",
    "pejzaż": "landscape",
    "mężczyzna": "man",
    "portret": "portrait",
    "autorskie": "original works",
    "żyd": "Jewish themes",
    "kobieta": "woman",
    "drzewo": "tree",
    "pieniądze": "money",
    "architektura": "architecture",
    "zwierzęta": "animals",
    "surrealizm": "surrealism",
    "woda": "water",
    "fantasy": "fantasy",
    "koń": "horse",
    "żołnierz": "soldier",
    "orientalny": "oriental themes",
    "broń": "weapon",
    "kwiaty": "flowers",
    "książka": "book",
    "pies": "dog",
    "wóz": "cart",
    "walka": "battle",
    "pejzaż górski": "mountain landscape",
    "józef brandt": "Józef Brandt",
    "dziewczynka": "girl",
    "van dyck": "Van Dyck",
    "ptak": "bird",
    "chłopiec": "boy",
    "ogień": "fire",
    "krowa": "cow",
    "akt": "nude",
    "dziecko": "child",
    "morze": "sea",
    "zima": "winter",
    "wieś": "countryside",
    "pole": "field",
    "szlachcic": "nobleman",
  },
  de: {
    "martwa natura": "Stillleben",
    "pejzaż": "Landschaft",
    "mężczyzna": "Mann",
    "portret": "Porträt",
    "autorskie": "eigene Werke",
    "żyd": "jüdische Motive",
    "kobieta": "Frau",
    "drzewo": "Baum",
    "pieniądze": "Geld",
    "architektura": "Architektur",
    "zwierzęta": "Tiere",
    "surrealizm": "Surrealismus",
    "woda": "Wasser",
    "fantasy": "Fantasy",
    "koń": "Pferd",
    "żołnierz": "Soldat",
    "orientalny": "orientalische Motive",
    "broń": "Waffe",
    "kwiaty": "Blumen",
    "książka": "Buch",
    "pies": "Hund",
    "wóz": "Wagen",
    "walka": "Kampf",
    "pejzaż górski": "Berglandschaft",
    "józef brandt": "Józef Brandt",
    "dziewczynka": "Mädchen",
    "van dyck": "Van Dyck",
    "ptak": "Vogel",
    "chłopiec": "Junge",
    "ogień": "Feuer",
    "krowa": "Kuh",
    "akt": "Akt",
    "dziecko": "Kind",
    "morze": "Meer",
    "zima": "Winter",
    "wieś": "Landschaft",
    "pole": "Feld",
    "szlachcic": "Adliger",
  },
  fr: {
    "martwa natura": "nature morte",
    "pejzaż": "paysage",
    "mężczyzna": "homme",
    "portret": "portrait",
    "autorskie": "œuvres originales",
    "żyd": "thèmes juifs",
    "kobieta": "femme",
    "drzewo": "arbre",
    "pieniądze": "argent",
    "architektura": "architecture",
    "zwierzęta": "animaux",
    "surrealizm": "surréalisme",
    "woda": "eau",
    "fantasy": "fantasy",
    "koń": "cheval",
    "żołnierz": "soldat",
    "orientalny": "thèmes orientaux",
    "broń": "arme",
    "kwiaty": "fleurs",
    "książka": "livre",
    "pies": "chien",
    "wóz": "charrette",
    "walka": "combat",
    "pejzaż górski": "paysage de montagne",
    "józef brandt": "Józef Brandt",
    "dziewczynka": "fillette",
    "van dyck": "Van Dyck",
    "ptak": "oiseau",
    "chłopiec": "garçon",
    "ogień": "feu",
    "krowa": "vache",
    "akt": "nu",
    "dziecko": "enfant",
    "morze": "mer",
    "zima": "hiver",
    "wieś": "campagne",
    "pole": "champ",
    "szlachcic": "noble",
  },
};

type DescriptionCopy = {
  intro: (title: string, method?: string) => string;
  motif: (tags?: string) => string;
  context: string;
  details: (parts: string[]) => string;
  availability: (label: string, availability: Artwork["availability"], saleMode: Artwork["saleMode"]) => string;
  technique: string;
  dimensions: string;
  year: string;
  framed: string;
  metaThemes: string;
  metaAvailability: (availability: Artwork["availability"], saleMode: Artwork["saleMode"]) => string;
};

const copy: Record<string, DescriptionCopy> = {
  pl: {
    intro: (title, method) => method
      ? `Obraz „${title}” to oryginalne malarstwo olejne Zbigniewa Corteza Zająca wykonane w technice: ${method.toLowerCase()}.`
      : `Obraz „${title}” to oryginalne malarstwo olejne Zbigniewa Corteza Zająca.`,
    motif: (tags) => tags
      ? `Tematyka i inspiracje dzieła obejmują: ${tags}.`
      : "Kompozycja jest autorską pracą z nurtu malarstwa realistycznego.",
    context: "Praca wpisuje się w klasyczne malarstwo realistyczne, łącząc warsztat olejny z inspiracją dawnymi mistrzami.",
    details: (parts) => parts.length ? `Dane techniczne: ${parts.join(", ")}.` : "",
    availability: (label, availability, saleMode) => {
      if (availability === "sold") return `Dostępność: ${label}. Dzieło zostało już sprzedane.`;
      if (availability === "reserved") return `Dostępność: ${label}. Dzieło jest chwilowo zarezerwowane.`;
      if (availability === "not_for_sale") return `Dostępność: ${label}. Dzieło nie jest przeznaczone na sprzedaż.`;
      if (availability === "gifted") return `Dostępność: ${label}. Obraz został podarowany.`;
      return saleMode === "inquiry"
        ? `Dostępność: ${label}. Szczegóły zakupu i prezentacji obrazu można ustalić bezpośrednio z artystą.`
        : `Dostępność: ${label}. Obraz jest dostępny do zakupu.`;
    },
    technique: "technika",
    dimensions: "wymiary",
    year: "rok",
    framed: "oprawa: w ramie",
    metaThemes: "Tematyka",
    metaAvailability: (availability, saleMode) => {
      if (availability === "sold") return "sprzedany";
      if (availability === "reserved") return "zarezerwowany";
      if (availability === "not_for_sale") return "nie na sprzedaż";
      if (availability === "gifted") return "podarowany";
      return saleMode === "inquiry" ? "dostępny – zapytaj o szczegóły" : "dostępny do kupienia";
    },
  },
  en: {
    intro: (title, method) => method
      ? `“${title}” is an original oil painting by Zbigniew Cortez Zając, created in the technique: ${method.toLowerCase()}.`
      : `“${title}” is an original oil painting by Zbigniew Cortez Zając.`,
    motif: (tags) => tags
      ? `The themes and inspirations of the work include: ${tags}.`
      : "The composition is an original work in the realist painting tradition.",
    context: "The painting belongs to the tradition of classical realist art, combining oil painting craft with inspiration drawn from the old masters.",
    details: (parts) => parts.length ? `Technical details: ${parts.join(", ")}.` : "",
    availability: (label, availability, saleMode) => {
      if (availability === "sold") return `Availability: ${label}. This work has already been sold.`;
      if (availability === "reserved") return `Availability: ${label}. The work is temporarily reserved.`;
      if (availability === "not_for_sale") return `Availability: ${label}. The work is not for sale.`;
      if (availability === "gifted") return `Availability: ${label}. The painting has been gifted.`;
      return saleMode === "inquiry"
        ? `Availability: ${label}. Purchase and presentation details can be arranged directly with the artist.`
        : `Availability: ${label}. The painting is available for purchase.`;
    },
    technique: "technique",
    dimensions: "dimensions",
    year: "year",
    framed: "framed",
    metaThemes: "Themes",
    metaAvailability: (availability, saleMode) => {
      if (availability === "sold") return "sold";
      if (availability === "reserved") return "reserved";
      if (availability === "not_for_sale") return "not for sale";
      if (availability === "gifted") return "gifted";
      return saleMode === "inquiry" ? "available on enquiry" : "available for purchase";
    },
  },
  de: {
    intro: (title, method) => method
      ? `„${title}“ ist ein originales Ölgemälde von Zbigniew Cortez Zając in der Technik: ${method.toLowerCase()}.`
      : `„${title}“ ist ein originales Ölgemälde von Zbigniew Cortez Zając.`,
    motif: (tags) => tags
      ? `Themen und Inspirationen des Werks sind: ${tags}.`
      : "Die Komposition ist eine eigenständige Arbeit aus der Tradition der realistischen Malerei.",
    context: "Das Werk gehört zur klassischen realistischen Malerei und verbindet die Ölmaltechnik mit Inspirationen aus der Kunst der alten Meister.",
    details: (parts) => parts.length ? `Technische Angaben: ${parts.join(", ")}.` : "",
    availability: (label, availability, saleMode) => {
      if (availability === "sold") return `Verfügbarkeit: ${label}. Das Werk wurde bereits verkauft.`;
      if (availability === "reserved") return `Verfügbarkeit: ${label}. Das Werk ist vorübergehend reserviert.`;
      if (availability === "not_for_sale") return `Verfügbarkeit: ${label}. Das Werk steht nicht zum Verkauf.`;
      if (availability === "gifted") return `Verfügbarkeit: ${label}. Das Gemälde wurde verschenkt.`;
      return saleMode === "inquiry"
        ? `Verfügbarkeit: ${label}. Kauf und Präsentation können direkt mit dem Künstler abgestimmt werden.`
        : `Verfügbarkeit: ${label}. Das Gemälde ist zum Kauf verfügbar.`;
    },
    technique: "Technik",
    dimensions: "Maße",
    year: "Jahr",
    framed: "gerahmt",
    metaThemes: "Themen",
    metaAvailability: (availability, saleMode) => {
      if (availability === "sold") return "verkauft";
      if (availability === "reserved") return "reserviert";
      if (availability === "not_for_sale") return "nicht zum Verkauf";
      if (availability === "gifted") return "verschenkt";
      return saleMode === "inquiry" ? "auf Anfrage erhältlich" : "zum Kauf verfügbar";
    },
  },
  fr: {
    intro: (title, method) => method
      ? `« ${title} » est une peinture à l’huile originale de Zbigniew Cortez Zając, réalisée selon la technique : ${method.toLowerCase()}.`
      : `« ${title} » est une peinture à l’huile originale de Zbigniew Cortez Zając.`,
    motif: (tags) => tags
      ? `Les thèmes et les inspirations de l’œuvre comprennent : ${tags}.`
      : "La composition est une œuvre originale issue de la tradition de la peinture réaliste.",
    context: "L’œuvre s’inscrit dans la peinture réaliste classique, associant le métier de la peinture à l’huile à l’inspiration des maîtres anciens.",
    details: (parts) => parts.length ? `Détails techniques : ${parts.join(", ")}.` : "",
    availability: (label, availability, saleMode) => {
      if (availability === "sold") return `Disponibilité : ${label}. L’œuvre a déjà été vendue.`;
      if (availability === "reserved") return `Disponibilité : ${label}. L’œuvre est temporairement réservée.`;
      if (availability === "not_for_sale") return `Disponibilité : ${label}. L’œuvre n’est pas à vendre.`;
      if (availability === "gifted") return `Disponibilité : ${label}. Le tableau a été offert.`;
      return saleMode === "inquiry"
        ? `Disponibilité : ${label}. Les modalités d’achat et de présentation peuvent être convenues directement avec l’artiste.`
        : `Disponibilité : ${label}. Le tableau est disponible à l’achat.`;
    },
    technique: "technique",
    dimensions: "dimensions",
    year: "année",
    framed: "encadré",
    metaThemes: "Thèmes",
    metaAvailability: (availability, saleMode) => {
      if (availability === "sold") return "vendu";
      if (availability === "reserved") return "réservé";
      if (availability === "not_for_sale") return "non disponible à la vente";
      if (availability === "gifted") return "offert";
      return saleMode === "inquiry" ? "disponible sur demande" : "disponible à l’achat";
    },
  },
};

function truncate(text: string, maxLength = 158) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const cut = normalized.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 80 ? lastSpace : maxLength).trim()}…`;
}

export function buildArtworkDescription(
  artwork: Artwork,
  languageCode: string,
  t: Translate,
): { paragraphs: string[]; metaDescription: string; plainText: string } {
  const title = artwork.title?.trim() || artwork.slug;
  const locale = copy[languageCode] ?? copy.pl;
  const tagDictionary = tagTranslations[languageCode] ?? tagTranslations.pl;
  const tags = artwork.tags
    .map((tag) => tagDictionary[tag.name.toLocaleLowerCase("pl")] ?? tag.name)
    .filter(Boolean);
  const method = artwork.method ? (t(artwork.method) ?? artwork.method) : undefined;
  const availabilityLabel = t(artwork.availability) ?? artwork.availability;

  const details: string[] = [];
  if (method) details.push(`${locale.technique}: ${method}`);
  if (artwork.size) details.push(`${locale.dimensions}: ${artwork.size}`);
  if (artwork.year) details.push(`${locale.year}: ${artwork.year}`);
  if (artwork.frame === true) details.push(locale.framed);
  if (artwork.frame === false) details.push(languageCode === "pl" ? "oprawa: bez ramy" : languageCode === "de" ? "ungerahmt" : languageCode === "fr" ? "sans cadre" : "unframed");

  const detailsSentence = locale.details(details);
  const availabilitySentence = locale.availability(availabilityLabel, artwork.availability, artwork.saleMode);
  const motifSentence = locale.motif(tags.length ? tags.join(", ") : undefined);
  const manualDescription = artwork.description?.trim();
  const contextParagraph = [detailsSentence, availabilitySentence].filter(Boolean).join(" ");

  const paragraphs = manualDescription
    ? [manualDescription, contextParagraph].filter(Boolean)
    : [
        `${locale.intro(title, method)} ${motifSentence} ${locale.context}`,
        contextParagraph,
      ].filter(Boolean);

  const metaParts = [
    title,
    method ? method.toLowerCase() : null,
    artwork.size,
    artwork.year,
  ].filter(Boolean);
  const metaTags = tags.length ? tags.slice(0, 3).join(", ") : "";
  const metaAvailability = locale.metaAvailability(artwork.availability, artwork.saleMode);
  const metaAvailabilitySentence = metaAvailability.charAt(0).toLocaleUpperCase(languageCode === "pl" ? "pl" : languageCode) + metaAvailability.slice(1);
  const metaDescription = truncate(
    `${metaParts.join(" – ")}${metaTags ? `. ${locale.metaThemes}: ${metaTags}` : ""}. ${metaAvailabilitySentence}.`,
  );

  return {
    paragraphs,
    metaDescription,
    plainText: paragraphs.join(" "),
  };
}
