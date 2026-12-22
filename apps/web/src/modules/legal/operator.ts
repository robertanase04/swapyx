/** The fiscal code (CUI), without the "RO" that only VAT payers add. */
const fiscalCode = "54919179";
/** Turn on when the VAT registration takes effect, with Stripe Tax. */
const vatRegistered = false;

/**
 * The "sediul profesional" in the trade register. Left out for now: it may
 * be a home address, and the test site opens for anyone with the link. The
 * law requires it before launch.
 */
const professionalOffice = null as string | null;

/**
 * Who runs Swapyx, as every legal page states it: a Romanian PFA (persoană
 * fizică autorizată, a sole trader). Copy the details exactly as the trade
 * register has them. Law 365/2002 art. 5, the GDPR (art. 13) and the DSA
 * (arts. 11-12) require them. If a company takes over, change this file and
 * bump the versions in documents.ts: members get another contract partner.
 */
export const operator = {
  legalName: "Tănase Robert-Eduard Persoană Fizică Autorizată",
  /** Follows the name in a sentence. */
  legalForm: "a sole trader (PFA) registered in Romania",
  professionalOffice,
  tradeRegisterNumber: "F2026031259000",
  taxId: vatRegistered ? `RO${fiscalCode}` : fiscalCode,
  vatRegistered,
  /** Shown as the general contact; must be answered by a person. */
  email: "hello@swapyx.com",
  supportEmail: "support@swapyx.com",
  privacyEmail: "privacy@swapyx.com",
  legalEmail: "legal@swapyx.com",
  safetyEmail: "safety@swapyx.com",
  /** DSA art. 11: the single point of contact for authorities. */
  authoritiesEmail: "authorities@swapyx.com",
  /** Languages we answer authorities and members in (DSA arts. 11-12). */
  languages: ["English", "Romanian"],
  /** False while a detail the law requires is missing. */
  isComplete: professionalOffice !== null,
  /** False until a lawyer has read these pages: shows a "draft" notice. */
  isReviewed: false,
} as const;

/** Romania's data protection authority, where members can complain. */
export const supervisoryAuthority = {
  name: "Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP)",
  address:
    "B-dul G-ral. Gheorghe Magheru 28-30, Sector 1, 010336 București, Romania",
  website: "https://www.dataprotection.ro",
} as const;
