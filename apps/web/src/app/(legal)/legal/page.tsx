import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { pageMetadata } from "@/i18n/page-metadata";
import { SiteLink } from "@/i18n/site-link";
import { datesIn } from "@/lib/dates";
import { documentOrder, legalDocuments } from "@/modules/legal";

export async function generateMetadata() {
  const t = await getTranslations("legal");
  return pageMetadata("/legal", {
    title: `${t("title")} · Swapyx`,
    description: t("description"),
  });
}

export default async function LegalIndexPage() {
  const [t, locale] = await Promise.all([
    getTranslations("legal"),
    getLocale(),
  ]);
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">{t("intro")}</p>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2">
        {[
          ...documentOrder.map((id) => ({
            ...legalDocuments[id],
            title: t(`documents.${id}.title`),
            summary: t(`documents.${id}.summary`),
          })),
          {
            id: "report",
            title: t("documents.report.title"),
            summary: t("documents.report.summary"),
            href: "/legal/report",
            version: "",
          },
        ].map((doc) => (
          <li key={doc.id}>
            <SiteLink
              href={doc.href}
              className="group flex h-full flex-col rounded-2xl bg-card p-5 shadow-card transition hover:shadow-lift"
            >
              <span className="flex items-center justify-between font-display text-lg font-semibold">
                {doc.title}
                <ArrowRight
                  className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary"
                  aria-hidden
                />
              </span>
              <span className="mt-1 text-sm text-muted-foreground">
                {doc.summary}
              </span>
              {doc.version && (
                <span className="mt-3 text-xs text-muted-foreground">
                  {t("since", { date: datesIn(locale).fullDate(doc.version) })}
                </span>
              )}
            </SiteLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
