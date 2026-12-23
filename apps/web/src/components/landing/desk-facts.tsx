import { useTranslations } from "next-intl";

const facts = ["wifi", "desk", "chair", "timeZone", "coworking"] as const;

/** What a listing will say about working there, with made-up values. */
export function DeskFacts() {
  const t = useTranslations("landing.facts");
  return (
    <figure>
      <dl className="divide-y rounded-2xl bg-card px-5 sm:px-7">
        {facts.map((fact) => (
          <div
            key={fact}
            className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-4"
          >
            <dt className="text-muted-foreground">{t(`${fact}.term`)}</dt>
            <dd className="font-display text-lg font-semibold">
              {t(`${fact}.detail`)}
            </dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-4 text-sm text-muted-foreground">
        {t("caption")}
      </figcaption>
    </figure>
  );
}
