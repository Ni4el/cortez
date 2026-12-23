import type { Artwork, MediaAsset } from "@/lib/catalog";
import { getArtworkPrice } from "@/lib/catalog";
import { localizedPath } from "@/lib/locale-routing";
import { getSeoLanguage } from "@/lib/seo";
import { absoluteUrl, siteUrl } from "@/lib/site-url";

export type JsonLdNode = Record<string, unknown>;

export type ArtworkStructuredData = {
  artwork: JsonLdNode;
  product?: JsonLdNode;
  offer?: JsonLdNode;
};

const availabilityUrls: Record<Artwork["availability"], string> = {
  available: "https://schema.org/InStock",
  reserved: "https://schema.org/LimitedAvailability",
  sold: "https://schema.org/SoldOut",
  gifted: "https://schema.org/SoldOut",
  not_for_sale: "https://schema.org/OutOfStock",
};

export function buildArtworkStructuredData(
  artwork: Artwork,
  options: { languageCode: string; currency: string; artMedium?: string; description?: string },
): ArtworkStructuredData | null {
  const title = artwork.title?.trim();
  if (!title) return null;

  const { languageCode, currency, artMedium, description: providedDescription } = options;
  const seo = getSeoLanguage(languageCode);
  const pageUrl = absoluteUrl(localizedPath(`/dziela/${artwork.slug}`, languageCode));
  const description = providedDescription?.trim() || artwork.description?.trim() || seo.pages.artwork.description.replace("{title}", title);
  const images = (artwork.images.length
    ? artwork.images
    : [artwork.highResolutionView, artwork.thumbnail, artwork.wallView].filter((image): image is MediaAsset => Boolean(image))
  ).map((image) => absoluteUrl(image.src));
  const keywords = artwork.tags.length ? artwork.tags.map((tag) => tag.name).join(", ") : undefined;
  const artworkId = `${pageUrl}#artwork`;
  const productId = `${pageUrl}#product`;
  const offerId = `${pageUrl}#offer`;
  const medium = artMedium ?? artwork.method;
  const price = getArtworkPrice(artwork, currency);
  const hasOffer = typeof price === "number"
    && Number.isFinite(price)
    && price >= 0
    && artwork.saleMode !== "none"
    && artwork.availability !== "not_for_sale"
    && artwork.availability !== "gifted";

  const artworkNode: JsonLdNode = {
    "@type": "VisualArtwork",
    "@id": artworkId,
    name: title,
    description,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    ...(images.length ? { image: images } : {}),
    creator: { "@id": `${siteUrl}/#artist` },
    ...(artwork.year ? { dateCreated: artwork.year } : {}),
    artform: seo.artForm,
    ...(medium ? { artMedium: medium } : {}),
    ...(keywords ? { keywords } : {}),
    ...(hasOffer ? { offers: { "@id": offerId } } : {}),
  };

  if (!hasOffer) return { artwork: artworkNode };

  const additionalProperty: JsonLdNode[] = [];
  if (medium) additionalProperty.push({ "@type": "PropertyValue", name: "Technique", value: medium });
  if (artwork.size) additionalProperty.push({ "@type": "PropertyValue", name: "Dimensions", value: artwork.size });
  if (artwork.year) additionalProperty.push({ "@type": "PropertyValue", name: "Year", value: artwork.year });
  if (artwork.frame === true) additionalProperty.push({ "@type": "PropertyValue", name: "Framed", value: "Yes" });

  const productNode: JsonLdNode = {
    "@type": "Product",
    "@id": productId,
    name: title,
    description,
    ...(images.length ? { image: images } : {}),
    sku: artwork.slug,
    url: pageUrl,
    category: seo.artForm,
    additionalType: "https://schema.org/VisualArtwork",
    ...(additionalProperty.length ? { additionalProperty } : {}),
    offers: { "@id": offerId },
  };

  const offerNode: JsonLdNode = {
    "@type": "Offer",
    "@id": offerId,
    url: pageUrl,
    price,
    priceCurrency: currency,
    availability: availabilityUrls[artwork.availability],
    seller: { "@id": `${siteUrl}/#artist` },
    itemOffered: { "@id": productId },
  };

  return { artwork: artworkNode, product: productNode, offer: offerNode };
}
