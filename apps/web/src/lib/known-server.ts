import "server-only";

import { getLocale, getTranslations } from "next-intl/server";
import { knownIn } from "./known";

/** useKnown for async server components, actions and API answers. */
export async function getKnown() {
  const [t, locale] = await Promise.all([
    getTranslations("known"),
    getLocale(),
  ]);
  return knownIn(t, locale);
}
