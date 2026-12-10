import legalContentJson from "@/i18n/legal-content.json";

export type LegalSection = {
  id: string;
  title: string;
  paragraphs?: string[];
  list?: string[];
};

export type LegalDocument = {
  title: string;
  intro?: string;
  sections: LegalSection[];
};

export type LegalDocumentKey = "terms" | "privacy" | "seller";

export type LegalUi = {
  back: string;
  updated: string;
  bindingNote: string;
  pending: string;
  pendingValue: string;
  termsTitle: string;
  privacyTitle: string;
  sellerTitle: string;
};

type LegalContent = {
  ui: Record<string, LegalUi>;
  documents: Record<string, Record<LegalDocumentKey, LegalDocument>>;
};

const legalContent = legalContentJson as unknown as LegalContent;

export function getLegalUi(languageCode: string): LegalUi {
  return legalContent.ui[languageCode] ?? legalContent.ui.pl;
}

export function getLegalDocument(key: LegalDocumentKey, languageCode: string): LegalDocument {
  return legalContent.documents[languageCode]?.[key] ?? legalContent.documents.pl[key];
}
