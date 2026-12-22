import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FramedGallery } from "@/components/framed-gallery";
import { getFramedGalleryArtworks, getPublicArtworks } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";

export const dynamic = "force-dynamic";

export const generateMetadata = (): Promise<Metadata> => getLocalizedMetadata("framed", { path: "/obrazy-w-ramie" });

export default async function FramedArtworksPage() {
  if (!sectionVisibility.order) notFound();
  const [{ messages: m, language }, artworks] = await Promise.all([
    getRequestPreferences(),
    getPublicArtworks(),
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
