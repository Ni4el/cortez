import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExhibitionGallery } from "@/components/exhibition-gallery";
import { getPublicExhibition } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const exhibition = await getPublicExhibition((await params).slug);
  if (!sectionVisibility.exhibitions || !exhibition) {
    return { title: "Wystawa", robots: { index: false, follow: false } };
  }
  return getLocalizedMetadata("exhibitions", {
    path: `/wystawy/${exhibition.slug}`,
    title: exhibition.title,
    description: exhibition.description?.slice(0, 160) || undefined,
    image: exhibition.image?.src,
    type: "article",
  });
}

function formatDate(locale: string, date?: string) {
  return date ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(`${date}T00:00:00`)) : undefined;
}

export default async function ExhibitionDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!sectionVisibility.exhibitions) notFound();
  const { slug } = await params;
  const exhibition = await getPublicExhibition(slug);
  const { messages: m, language } = await getRequestPreferences();
  if (!exhibition) notFound();

  const start = formatDate(language.locale, exhibition.startDate);
  const end = formatDate(language.locale, exhibition.endDate);
  const dates = start && end ? `${start} — ${end}` : start || end;

  return (
    <article className="content-section exhibition-detail" aria-labelledby="exhibition-title">
      <div className="about-header">
        <Link className="back-arrow" href={localizedPath("/wystawy", language.code)} aria-label={m.allExhibitions}>
          <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
        </Link>
        <p className="eyebrow">{m.exhibition}</p>
      </div>
      <h1 id="exhibition-title">{exhibition.title}</h1>
      {exhibition.venue ? <p className="exhibition-venue">{exhibition.venue}</p> : null}
      {dates ? <p className="exhibition-dates">{dates}</p> : null}
      {exhibition.image ? <Image className="exhibition-detail-image" src={exhibition.image.src} alt={exhibition.image.alt} width={exhibition.image.width} height={exhibition.image.height} priority unoptimized /> : null}
      {exhibition.description ? <p className="exhibition-description about-copy">{exhibition.description}</p> : null}
      {exhibition.images.length > 1 ? <ExhibitionGallery images={exhibition.images.slice(1)} /> : null}
    </article>
  );
}
