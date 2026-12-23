import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FramedGallery } from "@/components/framed-gallery";
import { getFramedGalleryArtworks, getPublicArtworks } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";

type LocalePageProps = { params: Promise<{ locale: string }> };

export const generateMetadata = async ({ params }: LocalePageProps): Promise<Metadata> => {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "framed", { path: "/obrazy-w-ramie" });
};

export default async function FramedArtworksPage({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!sectionVisibility.order) notFound();
  const [{ messages: m, language }, artworks] = await Promise.all([
    getRequestPreferences(locale),
    getPublicArtworks(locale),
  ]);
  const framedArtworks = await getFramedGalleryArtworks(artworks);

  return (
    <section className="content-section framed-page" aria-labelledby="framed-title">
      <div className="about-header">
        <Link className="back-arrow" href={localizedPath("/zamow", language.code)} aria-label={m.framedBack} title={m.framedBack}>
          <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
        </Link>
        <p className="eyebrow">{m.framedEyebrow}</p>
      </div>
      <h1 id="framed-title">{m.framedTitle}</h1>
      <p className="framed-lead">{m.framedLead}</p>
      {framedArtworks.length ? (
        <FramedGallery artworks={framedArtworks} />
      ) : (
        <p className="framed-empty">{m.framedEmpty}</p>
      )}
    </section>
  );
}
