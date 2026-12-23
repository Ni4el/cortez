import type { Metadata } from "next";
import seoContent from "@/i18n/seo.json";
import { absoluteUrl, siteUrl } from "@/lib/site-url";
import { defaultLocale, localizedPath, supportedLocales } from "@/lib/locale-routing";

export type SeoPageKey = "home" | "about" | "catalogs" | "gallery" | "order" | "exhibitions" | "certification" | "catalog" | "artwork" | "room" | "framed";

type SeoPageContent = {
  title: string;
  description: string;
};

type SeoLanguageContent = {
  siteName: string;
  titleSuffix: string;
  locale: string;
  inLanguage: string;
  personJobTitle: string;
  artForm: string;
  defaultTitle: string;
  defaultDescription: string;
  keywords: string[];
  artworkImageAlt: string;
  artistImageAlt: string;
  galleryImageAlt: string;
  certificateImageAlt: string;
  knowsAbout: string[];
  pages: Record<SeoPageKey, SeoPageContent>;
};

const seoLanguages = seoContent as Record<string, SeoLanguageContent>;

const defaultPageImages: Partial<Record<SeoPageKey, string>> = {
  home: "/media/hero.webp",
  about: "/media/zbigniew_cortez_zajac.webp",
  gallery: "/media/wejscie_do_galerii2.webp",
};

export type SeoMetadataOptions = {
  path?: string;
  title?: string;
  description?: string;
  image?: string;
  type?: "website" | "article";
  absoluteTitle?: boolean;
  noIndex?: boolean;
  variables?: Record<string, string>;
  keywords?: string[];
  alternatePaths?: Record<string, string>;
};

export function getSeoLanguage(code: string): SeoLanguageContent {
  return seoLanguages[code] ?? seoLanguages.pl;
}

function interpolate(template: string, variables: Record<string, string> = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => variables[key] ?? "");
}

export function buildSeoMetadata(languageCode: string, page: SeoPageKey, options: SeoMetadataOptions = {}): Metadata {
  const seo = getSeoLanguage(languageCode);
  const content = seo.pages[page];
  const variables = options.variables ?? {};
  const title = options.title ?? interpolate(content.title, variables);
  const description = options.description ?? interpolate(content.description, variables);
  const fullTitle = options.absoluteTitle ? title : `${title} | ${seo.titleSuffix}`;
  const path = options.path;
  const imageSource = options.image ?? defaultPageImages[page] ?? "/media/hero.webp";
  const image = absoluteUrl(imageSource);
  const keywords = Array.from(new Set([...seo.keywords, ...(options.keywords ?? [])]));
  const canonical = path ? absoluteUrl(localizedPath(path, languageCode)) : undefined;
  const alternatePath = (code: string) => options.alternatePaths?.[code] ?? path;
  const languageAlternates = path
    ? Object.fromEntries([
        ...supportedLocales.map((code) => [code, absoluteUrl(localizedPath(alternatePath(code) ?? path, code))]),
        ["x-default", absoluteUrl(localizedPath(alternatePath(defaultLocale) ?? path, defaultLocale))],
      ])
    : undefined;

  return {
    title: options.absoluteTitle ? { absolute: title } : title,
    description,
    keywords,
    alternates: canonical ? { canonical, languages: languageAlternates } : undefined,
    openGraph: {
      title: fullTitle,
      description,
      url: canonical,
      siteName: seo.siteName,
      locale: seo.locale,
      alternateLocale: supportedLocales.filter((code) => code !== languageCode).map((code) => getSeoLanguage(code).locale),
      type: options.type ?? (page === "artwork" ? "article" : "website"),
      images: [{ url: image, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [image],
    },
    robots: options.noIndex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        },
  };
}

export { siteUrl };
