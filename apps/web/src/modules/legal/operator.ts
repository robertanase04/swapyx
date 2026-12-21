/**
 * Who runs Swapyx, as every legal page states it. Fill in once the company
 * exists; until then the pages show a "draft" notice (see isComplete).
 * Law 365/2002 art. 5 and the DSA (arts. 11-12) require these details.
 */
export const operator = {
  legalName: "[Company name] S.R.L.",
  registeredOffice: "[Street and number, city, county], Romania",
  tradeRegisterNumber: "[J00/0000/2027]",
  taxId: "[RO00000000]",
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
  isComplete: false,
} as const;

/** Romania's data protection authority, where members can complain. */
export const supervisoryAuthority = {
  name: "Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP)",
  address:
    "B-dul G-ral. Gheorghe Magheru 28-30, Sector 1, 010336 București, Romania",
  website: "https://www.dataprotection.ro",
} as const;
