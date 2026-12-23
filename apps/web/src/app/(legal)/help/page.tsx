import { parseQuestions } from "@swapyx/i18n";
import { ChevronDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageText } from "@/components/legal/page-text";
import { pageMetadata } from "@/i18n/page-metadata";
import { membershipIsRequired } from "@/modules/billing/server";
import { operator } from "@/modules/legal";
import { getPage } from "@/modules/legal/server";

export async function generateMetadata() {
  const t = await getTranslations("help");
  return pageMetadata("/help", {
    title: `${t("title")} · Swapyx`,
    description: t("description"),
  });
}

/** The answers are in packages/i18n/pages/<language>/help.md. */
export default async function HelpPage() {
  const [t, { sections: topics }] = await Promise.all([
    getTranslations("help"),
    getPage("help"),
  ]);
  const show = [membershipIsRequired() ? "membership" : "free"];
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {t.rich("intro", {
          email: operator.supportEmail,
          mail: (chunks) => (
            <a
              href={`mailto:${operator.supportEmail}`}
              className="font-medium text-primary hover:underline"
            >
              {chunks}
            </a>
          ),
        })}
      </p>

      <nav aria-label={t("topics")} className="mt-8 flex flex-wrap gap-2">
        {topics.map((topic) => (
          <a
            key={topic.id}
            href={`#${topic.id}`}
            className="rounded-full border px-3.5 py-1.5 text-sm font-medium hover:bg-secondary"
          >
            {topic.title}
          </a>
        ))}
      </nav>

      {topics.map((topic) => (
        <section key={topic.id} id={topic.id} className="mt-12 scroll-mt-24">
          <h2 className="mb-4 text-2xl font-bold tracking-[-0.02em]">
            {topic.title}
          </h2>
          <div className="divide-y overflow-hidden rounded-2xl bg-card shadow-card">
            {parseQuestions(topic.markdown).map((faq) => (
              <details key={faq.question} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium hover:bg-secondary/50 [&::-webkit-details-marker]:hidden">
                  {faq.question}
                  <ChevronDown
                    className="size-4 shrink-0 text-muted-foreground transition group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="px-5 pb-5 leading-relaxed text-muted-foreground [&_a]:font-medium [&_a]:text-primary [&_a:hover]:underline [&_p+p]:mt-2">
                  <PageText markdown={faq.answer} show={show} />
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
