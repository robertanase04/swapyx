import { CircleAlert, Printer } from "lucide-react";
import Link from "next/link";
import {
  documentOrder,
  formatLegalDate,
  legalDocuments,
  operator,
  type LegalDocumentId,
} from "@/modules/legal";
import { PrintButton } from "./print-button";

export type LegalSection = {
  id: string;
  title: string;
  body: React.ReactNode;
};

/**
 * A legal page: plain-language summary on top, numbered sections with a
 * table of contents beside them, and the version and date it took effect.
 */
export function LegalDocument({
  id,
  intro,
  sections,
}: {
  id: LegalDocumentId;
  intro: React.ReactNode;
  sections: LegalSection[];
}) {
  const meta = legalDocuments[id];
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 lg:py-14">
      {!(operator.isComplete && operator.isReviewed) && (
        <p className="mb-8 flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning print:hidden">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Draft. A lawyer reviews this text before launch.
            {!operator.isComplete &&
              " Details in square brackets are still to be filled in."}
          </span>
        </p>
      )}

      <div className="lg:grid lg:grid-cols-[15rem_1fr] lg:gap-14">
        <aside className="hidden lg:block print:hidden">
          <nav aria-label="Legal documents" className="sticky top-8">
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Legal
            </p>
            <ul className="mb-8 space-y-1 text-sm">
              {documentOrder.map((docId) => {
                const doc = legalDocuments[docId];
                const current = docId === id;
                return (
                  <li key={docId}>
                    <Link
                      href={doc.href}
                      aria-current={current ? "page" : undefined}
                      className={
                        current
                          ? "block rounded-md bg-primary-soft px-2 py-1 font-semibold text-primary"
                          : "block rounded-md px-2 py-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }
                    >
                      {doc.title}
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link
                  href="/help"
                  className="block rounded-md px-2 py-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  Help and FAQ
                </Link>
              </li>
            </ul>
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              On this page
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
              {meta.title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <span>
                In effect from {formatLegalDate(meta.version)} · Version{" "}
                {meta.version}
              </span>
              <PrintButton>
                <Printer className="size-4" aria-hidden /> Print or save as PDF
              </PrintButton>
            </div>
            <div className="mt-6 rounded-2xl bg-card p-5 text-[0.95rem] leading-relaxed shadow-card sm:p-6">
              <p className="mb-2 text-xs font-semibold tracking-wide text-primary uppercase">
                In short
              </p>
              {intro}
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
                {section.body}
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
