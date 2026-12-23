import { CircleAlert, Printer } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { pageMetadata } from "@/i18n/page-metadata";
import { SiteLink } from "@/i18n/site-link";
import { datesIn } from "@/lib/dates";
import {
  documentOrder,
  legalDocuments,
  operator,
  type LegalDocumentId,
} from "@/modules/legal";
import { getPage } from "@/modules/legal/server";
import { PageText } from "./page-text";
import { PrintButton } from "./print-button";

export async function legalMetadata(id: LegalDocumentId): Promise<Metadata> {
  const t = await getTranslations("legal");
  return pageMetadata(legalDocuments[id].href, {
    title: `${t(`documents.${id}.title`)} · Swapyx`,
    description: t(`documents.${id}.summary`),
  });
}

/**
 * A legal page: plain-language summary on top, numbered sections with a
 * table of contents beside them, and the version and date it took effect.
 */
export async function LegalDocument({ id }: { id: LegalDocumentId }) {
  const [t, footer, locale, { intro, sections }] = await Promise.all([
    getTranslations("legal"),
    getTranslations("footer"),
    getLocale(),
    getPage(id),
  ]);
  const meta = legalDocuments[id];
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 lg:py-14">
      {!(operator.isComplete && operator.isReviewed) && (
        <p className="mb-8 flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning print:hidden">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {t("draft")} {!operator.isComplete && t("draftOffice")}
          </span>
        </p>
      )}

      <div className="lg:grid lg:grid-cols-[15rem_1fr] lg:gap-14">
        <aside className="hidden lg:block print:hidden">
          <nav aria-label={t("documentsLabel")} className="sticky top-8">
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("title")}
            </p>
            <ul className="mb-8 space-y-1 text-sm">
              {documentOrder.map((docId) => {
                const doc = legalDocuments[docId];
                const current = docId === id;
                return (
                  <li key={docId}>
                    <SiteLink
                      href={doc.href}
                      aria-current={current ? "page" : undefined}
                      className={
                        current
                          ? "block rounded-md bg-primary-soft px-2 py-1 font-semibold text-primary"
                          : "block rounded-md px-2 py-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }
                    >
                      {t(`documents.${docId}.title`)}
                    </SiteLink>
                  </li>
                );
              })}
              <li>
                <SiteLink
                  href="/help"
                  className="block rounded-md px-2 py-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  {footer("help")}
                </SiteLink>
              </li>
            </ul>
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("onThisPage")}
            </p>
            <ol className="max-h-[50vh] space-y-1 overflow-y-auto pr-2 text-sm">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="flex gap-2 rounded-md px-2 py-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <span className="w-5 shrink-0 tabular-nums">
                      {index + 1}.
                    </span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <article className="min-w-0">
          <header className="mb-8 border-b pb-8">
            <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
              {t(`documents.${id}.title`)}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <span>
                {t("inEffect", {
                  date: datesIn(locale).fullDate(meta.version),
                  version: meta.version,
                })}
              </span>
              <PrintButton>
                <Printer className="size-4" aria-hidden /> {t("print")}
              </PrintButton>
            </div>
            <div className="mt-6 rounded-2xl bg-card p-5 text-[0.95rem] leading-relaxed shadow-card sm:p-6">
              <p className="mb-2 text-xs font-semibold tracking-wide text-primary uppercase">
                {t("inShort")}
              </p>
              <div className="[&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">
                <PageText markdown={intro} />
              </div>
            </div>
          </header>

          <div className="legal-prose">
            {sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24"
              >
                <h2>
                  <span className="mr-2 text-muted-foreground tabular-nums">
                    {index + 1}.
                  </span>
                  {section.title}
                </h2>
                <PageText markdown={section.markdown} />
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
