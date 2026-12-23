import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArtworkCard } from "@/components/artwork-card";
import { ContactForm } from "@/components/contact-form";
import { ContactSocialLinks } from "@/components/contact-social-links";
import { JsonLd } from "@/components/json-ld";
import { LandingArtworkReveal } from "@/components/landing-artwork-reveal";
import { buildArtworkDescription } from "@/lib/artwork-description";
import { buildArtworkStructuredData } from "@/lib/artwork-schema";
import { getLandingFeaturedArtworks, getPublicArtworks } from "@/lib/catalog.server";
import { sortArtworksBySizeDescending } from "@/lib/catalog";
import { sectionVisibility } from "@/lib/site-sections";
import { PageNavigator } from "@/components/page-navigator";
import { LandingLink } from "@/components/landing-link";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { orderConfig } from "@/lib/order-config";
import { getSeoLanguage } from "@/lib/seo";
import { absoluteUrl, siteUrl } from "@/lib/site-url";

type LocalePageProps = { params: Promise<{ locale: string }> };

export const generateMetadata = async ({ params }: LocalePageProps) => {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "home", {
    path: "/",
    image: "/media/hero.webp",
    absoluteTitle: true,
  });
};

export default async function HomePage({ params }: LocalePageProps) {
  const { locale } = await params;
  const artworks = await getPublicArtworks(locale);
  const { messages: m, language, currency } = await getRequestPreferences(locale);
  const seo = getSeoLanguage(language.code);
  const heroImage = "/media/hero.webp";
  const curated = await getLandingFeaturedArtworks(artworks);
  const featuredArtworks = (curated.length ? curated : sortArtworksBySizeDescending(artworks)).slice(0, 4);
  const displayedArtworks = featuredArtworks.slice(0, 3);
  const homeUrl = absoluteUrl(localizedPath("/", language.code));
  const artworkSchemas = displayedArtworks
    .map((artwork) => buildArtworkStructuredData(artwork, {
      languageCode: language.code,
      currency,
      artMedium: artwork.method ? (m[artwork.method] ?? artwork.method) : undefined,
      description: buildArtworkDescription(artwork, language.code, (key) => m[key] ?? key).plainText,
    }))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const homeStructuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${homeUrl}#webpage`,
        url: homeUrl,
        name: seo.pages.home.title,
        description: seo.pages.home.description,
        inLanguage: seo.inLanguage,
        isPartOf: { "@id": `${siteUrl}/#website` },
        about: { "@id": `${siteUrl}/#artist` },
        primaryImageOfPage: { "@type": "ImageObject", url: absoluteUrl(heroImage) },
        ...(artworkSchemas.length ? { mainEntity: { "@id": `${homeUrl}#featured-artworks` } } : {}),
      },
      ...(artworkSchemas.length ? [{
        "@type": "ItemList",
        "@id": `${homeUrl}#featured-artworks`,
        name: m.works,
        numberOfItems: artworkSchemas.length,
        itemListElement: artworkSchemas.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: { "@id": item.artwork["@id"] },
        })),
      }] : []),
      ...artworkSchemas.flatMap((item) => [
        item.artwork,
        ...(item.product ? [item.product] : []),
        ...(item.offer ? [item.offer] : []),
      ]),
    ],
  };

  return (
    <div className="landing-page">
      <JsonLd data={homeStructuredData} />
      <PageNavigator />
      <section
        className="hero landing-section has-main-artwork"
        id="start"
        aria-labelledby="home-title"
        style={{ "--hero-image": `url("${heroImage}")` } as CSSProperties}
      >
        <div className="hero-content">
          <p className="eyebrow">Portfolio</p>
          <h1 id="home-title">
            {m.heroTitle}
          </h1>
          <p className="lede">{m.heroLead}</p>
          <div className="button-row">
            <Link className="button" href="#dziela" data-analytics="hero_view_works">{m.seeWorks}</Link>
            <LandingLink className="button button-secondary" href="/o-artyscie" data-analytics="hero_about">{m.meetArtist}</LandingLink>
          </div>
        </div>
      </section>

      {sectionVisibility.gallery && <section className="landing-section landing-about" id="galeria">
        <p className="eyebrow landing-about-eyebrow">{m.discoverSpace}</p>
        <div className="landing-about-image">
          <Image
            src="/media/wejscie_do_galerii2.webp"
            alt={seo.galleryImageAlt}
            width={1536}
            height={1024}
            sizes="(max-width: 900px) 100vw, 50vw"
          />
        </div>
        <div className="landing-about-content">
          <h2>{m.gallery}</h2>
          <p>{m.galleryLead}</p>
          <div className="landing-about-actions">
            <LandingLink className="button" href="/galeria" data-analytics="home_gallery">{m.chooseRoom}</LandingLink>
          </div>
        </div>
      </section>}

      <section className="landing-section" id="dziela">
        <div className="landing-section-heading"><div><p className="eyebrow">{m.collection}</p><h2>{m.works}</h2></div></div>
        <noscript><style>{".landing-artwork-reveal .artwork-grid > * { opacity: 1 !important; }"}</style></noscript>
        {featuredArtworks.length ? (
          <LandingArtworkReveal>
            <div className="artwork-grid">
              {displayedArtworks.map((artwork) => <ArtworkCard key={artwork.id} artwork={artwork} hideDetails />)}
              <div className="artwork-card discover-cell">
                <Link className="button" href={localizedPath("/katalogi", language.code)} data-analytics="home_catalog">{m.discover}</Link>
              </div>
            </div>
          </LandingArtworkReveal>
        ) : <p className="lede">{m.catalogPreparing}</p>}
      </section>

      {sectionVisibility.exhibitions && <section className="landing-section landing-panel" id="wystawy">
        <div><p className="eyebrow">{m.artMeetings}</p><h2>{m.exhibitions}</h2><p>{m.exhibitionsLead}</p></div>
        <LandingLink className="button" href="/wystawy" data-analytics="home_exhibitions">{m.exploreExhibitions} <span aria-hidden="true">→</span></LandingLink>
      </section>}

      <section className="landing-section landing-about" id="o-autorze">
        <p className="eyebrow landing-about-eyebrow">{m.artist}</p>
        <div className="landing-about-image">
          <Image
            src="/media/zbigniew_cortez_zajac.webp"
            alt={seo.artistImageAlt}
            width={1200}
            height={800}
            sizes="(max-width: 900px) 100vw, 50vw"
          />
        </div>
        <div className="landing-about-content">
          <h2>{m.about}</h2>
          <p>{m.aboutLead}</p>
          <div className="landing-about-actions">
            <LandingLink className="button" href="/o-artyscie" data-analytics="home_about">{m.moreAbout}</LandingLink>
          </div>
        </div>
      </section>

      {sectionVisibility.certification && <section className="landing-section landing-panel" id="certyfikacja">
        <div><p className="eyebrow">{m.authenticity}</p><h2>{m.certification}</h2><p>{m.certificationLead}</p></div>
        <LandingLink className="button" href="/certyfikacja">{m.certificationInfo} <span aria-hidden="true">→</span></LandingLink>
      </section>}

      {sectionVisibility.order && <section className="landing-section landing-about" id="zamow">
        <div className="landing-about-content">
          <p className="eyebrow">{m.individualProjects}</p>
          <h2>{m.order}</h2>
          <p>{m.orderLead}</p>
          <div className="landing-about-actions">
            <LandingLink className="button" href="/zamow" data-analytics="home_order">{m.orderInfo}</LandingLink>
          </div>
        </div>
        <div className="landing-about-image landing-order-image">
          <Image
            src="/media/order/autentycznosc.webp?v=20261208"
            alt={seo.certificateImageAlt}
            width={750}
            height={1000}
            sizes="(max-width: 900px) 100vw, 50vw"
            unoptimized
          />
        </div>
      </section>}

      <section className="landing-section landing-contact" id="kontakt">
        <div className="landing-contact-info">
          <p className="eyebrow">{m.contact}</p>
          <h2>{m.contactHeading}</h2>
          <p>{m.contactLead}</p>
          <div className="landing-contact-direct">
            <p className="landing-contact-label">{m.directContact}</p>
            <a href="tel:+48512075378">+48 512 075 378</a>
            <a href={`mailto:${orderConfig.galleryEmail}`}>{orderConfig.galleryEmail}</a>
          </div>
          <ContactSocialLinks />
        </div>
        <ContactForm
          email={orderConfig.galleryEmail}
          labels={{
            sender: m.contactSender,
            subject: m.contactSubject,
            message: m.contactMessage,
            send: m.sendMessage,
            opening: m.openingMail,
            sending: m.contactSending,
            sent: m.contactSent,
            error: m.contactError,
          }}
        />
      </section>
    </div>
  );
}
