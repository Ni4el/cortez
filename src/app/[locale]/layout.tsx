import type { Metadata } from "next";
import Script from "next/script";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { BackToTop } from "@/components/back-to-top";
import { ArtworkScrollRestorer } from "@/components/artwork-scroll-restorer";
import { LocaleProvider } from "@/components/locale-provider";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { ConsentProvider } from "@/components/consent-provider";
import { JsonLd } from "@/components/json-ld";
import { getRequestPreferences } from "@/lib/i18n.server";
import { isSupportedLocale, localizedPath } from "@/lib/locale-routing";
import { getSeoLanguage } from "@/lib/seo";
import { absoluteUrl, siteUrl } from "@/lib/site-url";
import "../globals.css";

// Public pages are static/ISR rendered per URL and locale. The selected currency
// is handled client-side, so cached HTML is shared by every visitor of a locale.
// Keep the ISR window long to avoid frequent response-store writes; admin edits
// invalidate the relevant data tags on demand.
export const dynamic = "force-static";
export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const { language } = await getRequestPreferences(locale);
  const seo = getSeoLanguage(language.code);
  const heroImage = absoluteUrl("/media/hero.webp");
  const homeUrl = absoluteUrl(localizedPath("/", language.code));
  return {
    metadataBase: new URL(siteUrl),
    title: { default: seo.defaultTitle, template: `%s | ${seo.titleSuffix}` },
    description: seo.defaultDescription,
    keywords: seo.keywords,
    applicationName: seo.siteName,
    authors: [{ name: "Zbigniew Cortez Zając", url: siteUrl }],
    creator: "Zbigniew Cortez Zając",
    publisher: "Zbigniew Cortez Zając",
    robots: {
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
    alternates: { canonical: homeUrl },
    openGraph: {
      type: "website",
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      url: homeUrl,
      siteName: seo.siteName,
      locale: seo.locale,
      images: [{ url: heroImage, alt: seo.siteName }],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      images: [heroImage],
    },
    icons: {
      icon: [
        { url: "/media/favicons/favicon.ico", type: "image/x-icon", sizes: "48x48" },
        { url: "/media/favicons/cortez-favicon-512.png", type: "image/png", sizes: "512x512" },
      ],
      shortcut: "/media/favicons/favicon.ico",
      apple: [{ url: "/media/favicons/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
    },
  };
}

const themeInitScript = `(function(){try{var t=localStorage.getItem("cortez-theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const preferences = await getRequestPreferences(locale);
  const seo = getSeoLanguage(locale);
  const homeUrl = absoluteUrl(localizedPath("/", locale));
  const artistImageUrl = absoluteUrl("/media/zbigniew_cortez_zajac.webp");
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: homeUrl,
        name: seo.siteName,
        description: seo.defaultDescription,
        inLanguage: seo.inLanguage,
        publisher: { "@id": `${siteUrl}/#artist` },
      },
      {
        "@type": "Person",
        "@id": `${siteUrl}/#artist`,
        name: "Zbigniew Zając",
        alternateName: ["Zbigniew Cortez Zając", "Cortez"],
        jobTitle: seo.personJobTitle,
        description: seo.defaultDescription,
        url: homeUrl,
        image: {
          "@type": "ImageObject",
          "@id": `${siteUrl}/#artist-image`,
          url: artistImageUrl,
          contentUrl: artistImageUrl,
          width: 1200,
          height: 800,
          caption: seo.artistImageAlt,
        },
        birthPlace: { "@type": "Place", name: "Katowice, Polska" },
        nationality: { "@type": "Country", name: "Polska" },
        knowsAbout: seo.knowsAbout,
        sameAs: [
          "https://www.facebook.com/cortezmalarzpl/",
          "https://www.instagram.com/cortez.malarz/",
        ],
      },
    ],
  };

  return (
    <html lang={locale} data-theme="dark" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">{themeInitScript}</Script>
      </head>
      <body>
        <JsonLd data={structuredData} />
        <LocaleProvider language={preferences.language} currency={preferences.currency} currencies={preferences.currencies} defaults={preferences.defaults}>
        <ConsentProvider>
        <AnalyticsProvider>
        <a className="skip-link" href="#main-content">{preferences.messages.skip}</a>
        <ArtworkScrollRestorer />
        <div className="site-shell">
          <SiteHeader />
          <main id="main-content">{children}</main>
          <BackToTop />
          <SiteFooter />
        </div>
        </AnalyticsProvider>
        </ConsentProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
