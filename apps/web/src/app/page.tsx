import { getTranslations } from "next-intl/server";
import { LanguageSelect } from "@/components/app/language-select";
import { DeskFacts } from "@/components/landing/desk-facts";
import { SwapScene } from "@/components/landing/swap-scene";
import { Wordmark } from "@/components/landing/wordmark";
import { SiteFooter } from "@/components/legal/site-footer";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/i18n/page-metadata";
import { WaitlistForm } from "@/modules/waitlist";

const steps = ["list", "match", "go"] as const;

const container = "mx-auto w-full max-w-6xl px-5 sm:px-8";

export async function generateMetadata() {
  const t = await getTranslations("site");
  return pageMetadata("/", {
    title: t("title"),
    description: t("description"),
  });
}

export default async function HomePage() {
  const t = await getTranslations("landing");
  return (
    <>
      <header className={`${container} flex items-center justify-between py-5`}>
        <Wordmark />
        <div className="flex items-center gap-1 sm:gap-3">
          <LanguageSelect compact />
          <Button asChild variant="outline" className="h-10 px-4">
            <a href="#waitlist">{t("join")}</a>
          </Button>
        </div>
      </header>

      <main>
        <section
          className={`${container} grid items-center gap-12 pt-8 pb-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-10 lg:pb-20`}
        >
          <div>
            <h1 className="text-[2.75rem] leading-[1.02] font-bold tracking-[-0.03em] sm:text-6xl xl:text-7xl">
              {t("title")}
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
              {t("intro")}
            </p>
            <Button asChild className="mt-8 h-12 px-6 text-base">
              <a href="#waitlist">{t("join")}</a>
            </Button>
            <p className="mt-3 max-w-[46ch] text-sm text-muted-foreground">
              {t("offer")}
            </p>
          </div>
          <SwapScene />
        </section>

        <section
          id="waitlist"
          className="bg-primary py-16 text-primary-foreground lg:py-24"
        >
          <div className={container}>
            <WaitlistForm>
              <h2 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">
                {t("wakeUp")}
              </h2>
              <p className="mt-5 max-w-[46ch] text-lg leading-relaxed">
                {t("windows")}
              </p>
            </WaitlistForm>
          </div>
        </section>

        <section className="bg-card py-20 lg:py-24">
          <div className={container}>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {t("how")}
            </h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step, index) => (
                <li key={step} className="border-t-2 border-primary pt-5">
                  <h3 className="text-xl font-semibold">
                    {index + 1}. {t(`steps.${step}.title`)}
                  </h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">
                    {t(`steps.${step}.body`)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={`${container} py-20 lg:py-28`}>
          <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {t("monday")}
              </h2>
              <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
                {t("mondayBody")}
              </p>
            </div>
            <DeskFacts />
          </div>
        </section>

        <section className="bg-accent text-accent-foreground">
          <div
            className={`${container} flex flex-col gap-8 py-16 md:flex-row md:items-center md:justify-between lg:py-20`}
          >
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {t("noHome")}
              </h2>
              <p className="mt-4 max-w-[56ch] text-lg leading-relaxed">
                {t("noHomeBody")}
              </p>
            </div>
            <Button
              asChild
              className="h-12 self-start bg-foreground px-6 text-base hover:bg-foreground/85 md:self-center"
            >
              <a href="#waitlist">{t("pickCities")}</a>
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter narrow />
    </>
  );
}
