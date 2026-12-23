import "server-only";

import { fillPage, parsePage, type Locale, type PageName } from "@swapyx/i18n";
import { MAX_BOUGHT_NIGHTS, SERVICE_FEE_PERCENT } from "@swapyx/validation";
import { getLocale, getTranslations } from "next-intl/server";
import { operator, supervisoryAuthority } from "./operator";

// One import per language: Turbopack can't follow two unknown parts in a path.
const files: Record<Locale, (page: PageName) => Promise<{ default: string }>> =
  {
    en: (page) => import(`@swapyx/i18n/pages/en/${page}.md`),
    ro: (page) => import(`@swapyx/i18n/pages/ro/${page}.md`),
    fr: (page) => import(`@swapyx/i18n/pages/fr/${page}.md`),
    de: (page) => import(`@swapyx/i18n/pages/de/${page}.md`),
    it: (page) => import(`@swapyx/i18n/pages/it/${page}.md`),
    es: (page) => import(`@swapyx/i18n/pages/es/${page}.md`),
    zh: (page) => import(`@swapyx/i18n/pages/zh/${page}.md`),
  };

/**
 * A help or legal page in the visitor's language, with our details in
 * place. The texts are in packages/i18n/pages.
 */
export async function getPage(page: PageName) {
  const [locale, t] = await Promise.all([
    getLocale(),
    getTranslations("legal"),
  ]);
  const office = operator.professionalOffice;
  const values = {
    legalName: operator.legalName,
    tradeRegisterNumber: operator.tradeRegisterNumber,
    taxId: operator.taxId,
    email: operator.email,
    supportEmail: operator.supportEmail,
    privacyEmail: operator.privacyEmail,
    legalEmail: operator.legalEmail,
    safetyEmail: operator.safetyEmail,
    authoritiesEmail: operator.authoritiesEmail,
    /** ", with its professional office at …" */
    officeClause: office ? t("officeClause", { office }) : "",
    office: office ? `, ${office}` : "",
    officeOrMissing: office ?? t("officeMissing"),
    vat: t(operator.vatRegistered ? "vatRegistered" : "vatNotRegistered"),
    authorityName: supervisoryAuthority.name,
    authorityAddress: supervisoryAuthority.address,
    authoritySite: supervisoryAuthority.website,
    maxBoughtNights: MAX_BOUGHT_NIGHTS,
    serviceFeePercent: SERVICE_FEE_PERCENT,
  };
  return parsePage(fillPage((await files[locale](page)).default, values));
}
