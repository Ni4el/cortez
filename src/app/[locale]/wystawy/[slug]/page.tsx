import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExhibitionGallery } from "@/components/exhibition-gallery";
import { JsonLd } from "@/components/json-ld";
import { StorageThumbnail } from "@/components/storage-thumbnail";
import { buildBreadcrumbList } from "@/lib/breadcrumbs";
import { getPublicExhibition } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";

type ExhibitionDetailPageProps = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: ExhibitionDetailPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const exhibition = await getPublicExhibition(slug, locale);
  if (!sectionVisibility.exhibitions || !exhibition) {
    return { title: "Wystawa", robots: { index: false, follow: false } };
  }
  return getLocalizedMetadata(locale, "exhibitions", {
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

export default async function ExhibitionDetailPage({ params }: ExhibitionDetailPageProps) {
  if (!sectionVisibility.exhibitions) notFound();
  const { locale, slug } = await params;
  const [exhibition, { messages: m, language }] = await Promise.all([
    getPublicExhibition(slug, locale),
    getRequestPreferences(locale),
  ]);
  if (!exhibition) notFound();

  const start = formatDate(language.locale, exhibition.startDate);
  const end = formatDate(language.locale, exhibition.endDate);
  const dates = start && end ? `${start} — ${end}` : start || end;

  return (
    <article className="content-section exhibition-detail" aria-labelledby="exhibition-title">
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [buildBreadcrumbList([
          { name: m.home, path: "/" },
          { name: m.exhibitions, path: "/wystawy" },
          { name: exhibition.title, path: `/wystawy/${exhibition.slug}` },
        ], language.code)],
      }} />
      <div className="about-header">
        <Link className="back-arrow" href={localizedPath("/wystawy", language.code)} aria-label={m.allExhibitions}>
          <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
        </Link>
        <p className="eyebrow">{m.exhibition}</p>
      </div>
      <h1 id="exhibition-title">{exhibition.title}</h1>
      {exhibition.venue ? <p className="exhibition-venue">{exhibition.venue}</p> : null}
      {dates ? <p className="exhibition-dates">{dates}</p> : null}
      {exhibition.image ? <StorageThumbnail className="exhibition-detail-image" layout="intrinsic" src={exhibition.image.src} alt={exhibition.image.alt} width={exhibition.image.width} height={exhibition.image.height} sizes="(max-width: 900px) 100vw, 52rem" loading="eager" fetchPriority="high" /> : null}
      {exhibition.description ? <p className="exhibition-description about-copy">{exhibition.description}</p> : null}
      {exhibition.images.length > 1 ? <ExhibitionGallery images={exhibition.images.slice(1)} /> : null}
    </article>
  );
}
