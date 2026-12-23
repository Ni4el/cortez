import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { JsonLd } from "@/components/json-ld";
import { StorageThumbnail } from "@/components/storage-thumbnail";
import { buildBreadcrumbList } from "@/lib/breadcrumbs";
import { getPublicExhibitions } from "@/lib/catalog.server";
import { LandingBackButton } from "@/components/landing-back-button";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";

type LocalePageProps = { params: Promise<{ locale: string }> };

export const generateMetadata = async ({ params }: LocalePageProps) => {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "exhibitions", { path: "/wystawy" });
};

function formatDate(locale: string, date?: string) {
  return date ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(`${date}T00:00:00`)) : undefined;
}

export default async function ExhibitionsPage({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!sectionVisibility.exhibitions) notFound();
  const [exhibitions, { messages: m, language }] = await Promise.all([
    getPublicExhibitions(locale),
    getRequestPreferences(locale),
  ]);

  if (!exhibitions.length) {
    return <EmptyState eyebrow={m.exhibitions} title={m.exhibitionsEmptyTitle} backButton={<LandingBackButton defaultHash="#wystawy" />}><p>{m.exhibitionsEmpty}</p></EmptyState>;
  }

  return (
    <section className="content-section exhibitions-page" aria-labelledby="exhibitions-title">
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [buildBreadcrumbList([
          { name: m.home, path: "/" },
          { name: m.exhibitions, path: "/wystawy" },
        ], language.code)],
      }} />
      <div className="about-header">
        <LandingBackButton defaultHash="#wystawy" />
        <p className="eyebrow">{m.exhibitions}</p>
      </div>
      <h1 id="exhibitions-title">{m.exhibitionsTitle}</h1>
      <div className="exhibition-list">
        {exhibitions.map((exhibition) => {
          const start = formatDate(language.locale, exhibition.startDate);
          const end = formatDate(language.locale, exhibition.endDate);
          const dates = start && end ? `${start} — ${end}` : start || end;
          return <Link className="exhibition-card" href={localizedPath(`/wystawy/${exhibition.slug}`, language.code)} data-analytics="exhibition_open" key={exhibition.id}>
            {exhibition.image ? <div className="exhibition-image"><StorageThumbnail src={exhibition.image.src} alt={exhibition.image.alt} sizes="(max-width: 700px) 35vw, 17rem" /></div> : <div className="exhibition-image exhibition-image-placeholder" aria-hidden="true" />}
            <div className="exhibition-copy">
              <h2>{exhibition.title}</h2>
              {exhibition.venue ? <p className="exhibition-venue">{exhibition.venue}</p> : null}
              {dates ? <p className="exhibition-dates">{dates}</p> : null}
              <span className="exhibition-link">{m.details} <span aria-hidden="true">→</span></span>
            </div>
          </Link>;
        })}
      </div>
    </section>
  );
}
