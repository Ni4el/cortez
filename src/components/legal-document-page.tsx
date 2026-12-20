import Link from "next/link";
import { LandingBackButton } from "@/components/landing-back-button";
import { orderConfig } from "@/lib/order-config";
import type { LegalDocument, LegalUi } from "@/lib/legal";
import { localizedPath } from "@/lib/locale-routing";

type LegalDocumentPageProps = {
  document: LegalDocument;
  ui: LegalUi;
  eyebrow: string;
  locale: string;
  pending?: boolean;
};

export function LegalDocumentPage({ document, ui, eyebrow, locale, pending = false }: LegalDocumentPageProps) {
  const replaceTokens = (value: string) => value
    .replaceAll("{{email}}", orderConfig.galleryEmail)
    .replaceAll("{{sellerName}}", orderConfig.seller.name)
    .replaceAll("{{sellerAddress}}", orderConfig.seller.address || ui.pendingValue)
    .replaceAll("{{reservationDays}}", String(orderConfig.reservationDays));

  return (
    <article className="content-section legal-page" aria-labelledby="legal-title">
      <div className="about-header">
        <LandingBackButton defaultHash="#zamow" />
        <p className="eyebrow">{eyebrow}</p>
      </div>
      <h1 id="legal-title" lang="pl">{document.title}</h1>
      <p className="legal-updated">{ui.updated}</p>
      {ui.bindingNote ? <p className="legal-note">{ui.bindingNote}</p> : null}
      {pending ? <p className="legal-note legal-pending">{ui.pending}</p> : null}
      <div className="legal-body" lang="pl">
        {document.intro ? <p className="legal-intro">{replaceTokens(document.intro)}</p> : null}
        {document.sections.map((section) => (
          <section className="legal-section" id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            {section.paragraphs?.map((paragraph, index) => (
              <p key={`${section.id}-${index}`}>{replaceTokens(paragraph)}</p>
            ))}
            {section.list ? (
              <ul>
                {section.list.map((item) => <li key={item}>{replaceTokens(item)}</li>)}
              </ul>
            ) : null}
          </section>
        ))}
      </div>
      <Link className="text-link legal-back" href={localizedPath("/zamow", locale)}>{ui.back}</Link>
    </article>
  );
}
