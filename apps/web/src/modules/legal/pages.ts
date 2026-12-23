import "server-only";

import { fillPage, parsePage, type Locale, type PageName } from "@swapyx/i18n";
import { MAX_BOUGHT_NIGHTS, SERVICE_FEE_PERCENT } from "@swapyx/validation";
import { getLocale, getTranslations } from "next-intl/server";
import { operator, supervisoryAuthority } from "./operator";

async function read(locale: Locale, page: PageName): Promise<string> {
  const file = await import(`@swapyx/i18n/pages/${locale}/${page}.md`);
  return file.default as string;
}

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
  return parsePage(fillPage(await read(locale, page), values));
}
