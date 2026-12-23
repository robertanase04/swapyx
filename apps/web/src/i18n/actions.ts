"use server";

import { getDb, userPreferences } from "@swapyx/db";
import { isLocale } from "@swapyx/i18n";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import type { ActionResult } from "@/lib/action-result";
import { visitorTimeZone } from "@/lib/time-zone";
import { getMember } from "@/modules/auth/server";
import { LOCALE_COOKIE, localeCookieOptions } from "./cookie";

/** Changes the language in this browser and, when signed in, the account. */
export async function saveLocale(locale: string): Promise<ActionResult> {
  try {
    if (!isLocale(locale)) throw new Error(`Unknown language: ${locale}`);
    const member = await getMember();
    if (member) {
      await getDb()
        .insert(userPreferences)
        .values({
          userId: member.id,
          locale,
          timeZone: await visitorTimeZone(),
        })
        .onConflictDoUpdate({
          target: userPreferences.userId,
          set: { locale },
        });
    }
    (await cookies()).set(LOCALE_COOKIE, locale, localeCookieOptions);
  } catch (error) {
    console.error("Saving the language failed", error);
    return { ok: false, error: (await getTranslations("errors"))("general") };
  }
  refresh();
  return { ok: true };
}
