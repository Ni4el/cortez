import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArtworkActions } from "@/components/artwork-actions";
import { ArtworkViewTracker } from "@/components/artwork-view-tracker";
import { ArtworkImageViewer } from "@/components/artwork-image-viewer";
import { ArtworkBackButton } from "@/components/artwork-back-button";
import { JsonLd } from "@/components/json-ld";
import { ArtworkPrice } from "@/components/artwork-price";
import { buildArtworkDescription } from "@/lib/artwork-description";
import { buildArtworkStructuredData } from "@/lib/artwork-schema";
import { buildBreadcrumbList } from "@/lib/breadcrumbs";
import { getPublicArtwork } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";

type ArtworkPageProps = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: ArtworkPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const artwork = await getPublicArtwork(slug, locale);
  const { messages: m } = await getRequestPreferences(locale);
  if (!artwork || !artwork.title) {
    return { title: m.artwork, robots: { index: false, follow: false } };
  }
  const description = buildArtworkDescription(artwork, locale, (key) => m[key] ?? key);
  return getLocalizedMetadata(locale, "artwork", {
    path: `/dziela/${artwork.slug}`,
    variables: { title: artwork.title },
    description: description.metaDescription,
    image: artwork.thumbnail?.src ?? artwork.highResolutionView?.src ?? artwork.wallView?.src,
    type: "article",
    keywords: [artwork.title, ...artwork.tags.map((tag) => tag.name)],
  });
}

export default async function ArtworkPage({ params }: ArtworkPageProps) {
  const { locale, slug } = await params;
  const artwork = await getPublicArtwork(slug, locale);
  const { messages: m, language, currency } = await getRequestPreferences(locale);
  if (!artwork || !artwork.title) notFound();

  const buyAvailable = artwork.availability === "available" && artwork.saleMode === "direct";
  const inquireAvailable = artwork.availability === "sold" || (artwork.availability === "available" && artwork.saleMode === "inquiry");
  const displayImage = artwork.highResolutionView ?? artwork.thumbnail ?? artwork.wallView;
  const galleryImages = artwork.images.length ? artwork.images : displayImage ? [displayImage] : [];
  const description = buildArtworkDescription(artwork, language.code, (key) => m[key] ?? key);
  const artworkSchema = buildArtworkStructuredData(artwork, {
    languageCode: language.code,
    currency,
    artMedium: artwork.method ? (m[artwork.method] ?? artwork.method) : undefined,
    description: description.plainText,
  });
  const structuredData = artworkSchema
    ? {
        "@context": "https://schema.org",
        "@graph": [
          artworkSchema.artwork,
          ...(artworkSchema.product ? [artworkSchema.product] : []),
          ...(artworkSchema.offer ? [artworkSchema.offer] : []),
          buildBreadcrumbList([
            { name: m.home, path: "/" },
            { name: m.catalogsEyebrow, path: "/katalogi" },
            { name: artwork.title, path: `/dziela/${artwork.slug}` },
          ], language.code),
        ],
      }
    : null;

  return (
    <article className="artwork-page">
      {structuredData ? <JsonLd data={structuredData} /> : null}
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
          {description.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          <p className={`status status-${artwork.availability}`}>{m[artwork.availability]}</p>
          <dl>
            {artwork.year ? <><dt>{m.year}</dt><dd>{artwork.year}</dd></> : null}
            {artwork.method ? <><dt>{m.technique}</dt><dd>{m[artwork.method] ?? artwork.method}</dd></> : null}
            {artwork.size ? <><dt>{m.dimensions}</dt><dd>{artwork.size}</dd></> : null}
            {artwork.frame === true ? <><dt>{m.inFrame}</dt><dd>{m.framedYes}</dd></> : null}
          </dl>
          <ArtworkPrice artwork={artwork} />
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
