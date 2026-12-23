import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TermsConsent } from "@/components/legal/terms-consent";
import { datesIn } from "@/lib/dates";
import { safeNext } from "@/lib/safe-next";
import { currentTermsVersion } from "@/modules/legal";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("consent");
  return { title: `${t("pageTitle")} · Swapyx`, robots: { index: false } };
}

/**
 * Shown after sign-up (any sign-in method) and whenever the Terms change in
 * a way members must agree to again.
 */
export default async function AcceptPage({
  searchParams,
}: PageProps<"/legal/accept">) {
  const [{ next }, t, locale] = await Promise.all([
    searchParams,
    getTranslations("consent"),
    getLocale(),
  ]);
  const target = safeNext(next);

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {t("intro", { date: datesIn(locale).fullDate(currentTermsVersion) })}
      </p>
      <div className="mt-8">
        <TermsConsent version={currentTermsVersion} next={target} />
      </div>
    </div>
  );
}
