import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArtworkActions } from "@/components/artwork-actions";
import { ArtworkViewTracker } from "@/components/artwork-view-tracker";
import { ArtworkImageViewer } from "@/components/artwork-image-viewer";
import { ArtworkBackButton } from "@/components/artwork-back-button";
import { JsonLd } from "@/components/json-ld";
import { formatPrice } from "@/lib/catalog";
import { getPublicArtwork } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { getSeoLanguage } from "@/lib/seo";
import { localizedPath } from "@/lib/locale-routing";
import { absoluteUrl, siteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

type ArtworkPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: ArtworkPageProps): Promise<Metadata> {
  const artwork = await getPublicArtwork((await params).slug);
  const { messages: m } = await getRequestPreferences();
  if (!artwork || !artwork.title) {
    return { title: m.artwork, robots: { index: false, follow: false } };
  }
  return getLocalizedMetadata("artwork", {
    path: `/dziela/${artwork.slug}`,
    variables: { title: artwork.title },
    image: artwork.thumbnail?.src ?? artwork.highResolutionView?.src ?? artwork.wallView?.src,
    type: "article",
    keywords: [artwork.title, ...artwork.tags.map((tag) => tag.name)],
  });
}

export default async function ArtworkPage({ params }: ArtworkPageProps) {
  const artwork = await getPublicArtwork((await params).slug);
  const { messages: m, language, currency, currencies } = await getRequestPreferences();
  if (!artwork || !artwork.title) notFound();

  const buyAvailable = artwork.availability === "available" && artwork.saleMode === "direct";
  const inquireAvailable = artwork.availability === "sold" || (artwork.availability === "available" && artwork.saleMode === "inquiry");
  const currencyFormat = currencies.find((item) => item.code === currency);
  const displayImage = artwork.highResolutionView ?? artwork.thumbnail ?? artwork.wallView;
  const galleryImages = artwork.images.length ? artwork.images : displayImage ? [displayImage] : [];
  const seo = getSeoLanguage(language.code);
  const pageUrl = absoluteUrl(localizedPath(`/dziela/${artwork.slug}`, language.code));
  const offer = typeof artwork.price === "number" ? {
    "@type": "Offer",
    price: artwork.price,
    priceCurrency: currency,
    availability: artwork.availability === "available"
      ? "https://schema.org/InStock"
      : artwork.availability === "reserved"
        ? "https://schema.org/PreOrder"
        : "https://schema.org/OutOfStock",
    url: pageUrl,
    seller: { "@id": `${siteUrl}/#artist` },
  } : undefined;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "VisualArtwork",
    "@id": `${pageUrl}#artwork`,
    name: artwork.title,
    description: artwork.description || seo.pages.artwork.description.replace("{title}", artwork.title),
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    image: galleryImages.map((image) => image.src),
    creator: { "@id": `${siteUrl}/#artist` },
    dateCreated: artwork.year,
    artform: seo.artForm,
    artMedium: artwork.method ? (m[artwork.method] ?? artwork.method) : undefined,
    keywords: artwork.tags.length ? artwork.tags.map((tag) => tag.name).join(", ") : undefined,
    offers: offer,
  };

  return (
    <article className="artwork-page">
      <JsonLd data={structuredData} />
      <ArtworkViewTracker slug={artwork.slug} />
      <div className="about-header">
        <ArtworkBackButton />
        <p className="eyebrow">{m.artwork}</p>
      </div>
      <div className="artwork-layout">
        <div className="artwork-view">
          {galleryImages.length ? (
            <ArtworkImageViewer images={galleryImages} artworkSlug={artwork.slug} />
          ) : <p className="media-unavailable">{m.mediaUnavailable}</p>}
        </div>
        <div className="artwork-details">
          <h1>{artwork.title}</h1>
          {artwork.description ? <p>{artwork.description}</p> : null}
          <p className={`status status-${artwork.availability}`}>{m[artwork.availability]}</p>
          <dl>
            {artwork.year ? <><dt>{m.year}</dt><dd>{artwork.year}</dd></> : null}
            {artwork.method ? <><dt>{m.technique}</dt><dd>{m[artwork.method] ?? artwork.method}</dd></> : null}
            {artwork.size ? <><dt>{m.dimensions}</dt><dd>{artwork.size}</dd></> : null}
            {artwork.frame === true ? <><dt>{m.inFrame}</dt><dd>{m.framedYes}</dd></> : null}
          </dl>
          {typeof artwork.price === "number" && currencyFormat ? <p className="artwork-price">{formatPrice(artwork.price, currency, currencyFormat)}</p> : null}
          {buyAvailable ? (
            <ArtworkActions mode="buy" slug={artwork.slug} title={artwork.title} size={artwork.size} />
          ) : inquireAvailable ? (
            <ArtworkActions mode="inquire" slug={artwork.slug} title={artwork.title} size={artwork.size} />
          ) : null}
        </div>
      </div>
    </article>
  );
}
