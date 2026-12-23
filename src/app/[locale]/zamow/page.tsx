import Link from "next/link";
import { notFound } from "next/navigation";
import { LandingBackButton } from "@/components/landing-back-button";
import { OrderImage } from "@/components/order-image";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";
import orderContent from "@/i18n/order-content.json";

type OrderDocument = {
  title: string;
  description: string;
  href: string;
};

type OrderContent = {
  title: string;
  lead?: string;
  documents?: {
    title: string;
    lead?: string;
    items: OrderDocument[];
  };
  sections: { title: string; paragraphs: string[] }[];
};

const orderImageVersion = "20261213";
const sectionImages = [
  { src: `/media/order/obraz_na_zamowienie.webp?v=${orderImageVersion}`, width: 1000, height: 1200 },
  { src: `/media/order/na_zywo.webp?v=${orderImageVersion}`, width: 842, height: 1000 },
  { src: `/media/order/rama_.webp?v=${orderImageVersion}`, width: 1200, height: 800 },
  { src: `/media/order/certyfikat.png?v=${orderImageVersion}`, width: 1200, height: 1697, fullHeight: true },
  { src: `/media/order/dostawa.webp?v=${orderImageVersion}`, width: 1000, height: 1260 },
] as const;

type LocalePageProps = { params: Promise<{ locale: string }> };

export const generateMetadata = async ({ params }: LocalePageProps) => {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "order", { path: "/zamow" });
};

export default async function OrderPage({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!sectionVisibility.order) notFound();
  const { messages: m, language } = await getRequestPreferences(locale);
  const content = (orderContent as Record<string, OrderContent>)[language.code] ?? orderContent.pl;

  return (
    <article className="content-section order-page" aria-labelledby="order-title">
      <div className="about-header">
        <LandingBackButton defaultHash="#zamow" />
        <p className="eyebrow">{m.orders}</p>
      </div>
      <h1 id="order-title">{content.title}</h1>
      {content.lead ? <p className="order-lead">{content.lead}</p> : null}
      <div className="order-sections">
        {content.sections.map((section, index) => {
          const image = sectionImages[index % sectionImages.length];
          return (
            <section className="order-section" key={section.title}>
              <OrderImage
                src={image.src}
                width={image.width}
                height={image.height}
                label={section.title}
                priority={index === 0}
                fullHeight={"fullHeight" in image && image.fullHeight}
                zoomable={"fullHeight" in image && image.fullHeight}
              />
              <div className="order-section-copy">
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {index === 0 ? <Link className="button order-section-cta" href={localizedPath("/#kontakt", language.code)}>{m.contact}</Link> : null}
                {index === 2 ? <Link className="button order-section-cta" href={localizedPath("/obrazy-w-ramie", language.code)}>{m.framedCta}</Link> : null}
              </div>
            </section>
          );
        })}
      </div>
      {content.documents ? (
        <section className="order-documents" aria-labelledby="order-documents-title">
          <div className="order-documents-heading">
            <h2 id="order-documents-title">{content.documents.title}</h2>
            {content.documents.lead ? <p>{content.documents.lead}</p> : null}
          </div>
          <ul className="order-document-list">
            {content.documents.items.map((item) => (
              <li key={item.href}>
                <Link className="order-document-link" href={localizedPath(item.href, language.code)}>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <span>{m.details}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
