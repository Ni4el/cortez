import Link from "next/link";
import { notFound } from "next/navigation";
import { LandingBackButton } from "@/components/landing-back-button";
import { OrderImage } from "@/components/order-image";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { sectionVisibility } from "@/lib/site-sections";
import orderContent from "@/i18n/order-content.json";

type OrderContent = {
  title: string;
  lead?: string;
  sections: { title: string; paragraphs: string[] }[];
};

const orderImageVersion = "20261208";
const sectionImages = [
  { src: `/media/order/obraz_na_zamowienie.webp?v=${orderImageVersion}`, width: 1000, height: 1200 },
  { src: `/media/order/dostawa.webp?v=${orderImageVersion}`, width: 1000, height: 1260 },
  { src: `/media/order/rama_.webp?v=${orderImageVersion}`, width: 1200, height: 800 },
  { src: `/media/order/autentycznosc.webp?v=${orderImageVersion}`, width: 750, height: 1000, fullHeight: true },
  { src: `/media/order/na_zywo.webp?v=${orderImageVersion}`, width: 842, height: 1000 },
] as const;

export const generateMetadata = () => getLocalizedMetadata("order");

export default async function OrderPage() {
  if (!sectionVisibility.order) notFound();
  const { messages: m, language } = await getRequestPreferences();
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
                {index === 0 ? <Link className="button order-section-cta" href="/#kontakt">{m.contact}</Link> : null}
              </div>
            </section>
          );
        })}
      </div>
    </article>
  );
}
