import Image from "next/image";
import { LandingBackButton } from "@/components/landing-back-button";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { getSeoLanguage } from "@/lib/seo";
import biographies from "@/i18n/biography.json";
import aboutFacts from "@/i18n/about-facts.json";

type LocalePageProps = { params: Promise<{ locale: string }> };

export const generateMetadata = async ({ params }: LocalePageProps) => {
  const { locale } = await params;
  return getLocalizedMetadata(locale, "about", {
    path: "/o-artyscie",
    image: "/media/zbigniew_cortez_zajac.webp",
  });
};

type AboutFacts = {
  title: string;
  items: string[];
};

export default async function AboutPage({ params }: LocalePageProps) {
  const { locale } = await params;
  const { messages: m, language } = await getRequestPreferences(locale);
  const seo = getSeoLanguage(language.code);
  const paragraphs = (biographies as Record<string, string[]>)[language.code] ?? biographies.pl;
  const facts = (aboutFacts as Record<string, AboutFacts>)[language.code] ?? aboutFacts.pl;
  return (
    <article className="content-section about-page" aria-labelledby="about-title">
      <div className="about-header">
        <LandingBackButton defaultHash="#o-autorze" />
        <p className="eyebrow">{m.aboutArtist}</p>
      </div>
      <div className="about-layout">
        <div className="about-hero">
          <div className="about-hero-image">
            <Image src="/media/zbigniew_cortez_zajac.webp" alt={seo.artistImageAlt} width={1200} height={800} priority />
          </div>
          <div className="about-hero-content">
            <h1 id="about-title">Zbigniew<br />Cortez<br />Zając</h1>
          </div>
        </div>
        <div className="about-copy">
          {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          <footer className="about-author">
            <p><strong>Piotr Qkla Kukla</strong> – {m.curator}<br />{m.curatorRole}<br />2020</p>
          </footer>
        </div>
        <aside className="about-facts" aria-label={facts.title}>
          <div className="about-facts-inner">
            <ul>
              {facts.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </aside>
      </div>
    </article>
  );
}
