import { ArrowRight, Compass, House } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { AuthHeading, authLinkClass } from "@/components/auth/auth-shell";

/** The last step: into the add-home flow, or on to where they were going. */
export function HomeStep({
  name,
  back,
  next,
}: {
  name: string;
  back: string;
  next: string | null;
}) {
  const t = useTranslations("welcome");
  return (
    <>
      <AuthHeading title={t("homeTitle", { name })}>
        {t("homeBody")}
      </AuthHeading>
      <div className="mt-8 space-y-3">
        <Link
          href="/homes/new?from=welcome"
          className="group flex items-center gap-4 rounded-2xl bg-primary p-5 text-primary-foreground shadow-card transition hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <House className="size-6" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block text-lg font-semibold">{t("addHome")}</span>
            <span className="block text-sm text-white/80">
              {t("addHomeHint")}
            </span>
          </span>
          <ArrowRight
            className="size-5 transition group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <Link
          href={next ?? "/explore"}
          className="group flex items-center gap-4 rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
            <Compass className="size-6" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block text-lg font-semibold">
              {next ? t("goBack") : t("lookAround")}
            </span>
            <span className="block text-sm text-muted-foreground">
              {t("laterHint")}
            </span>
          </span>
          <ArrowRight
            className="size-5 text-muted-foreground transition group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </div>
      <Link href={back} className={`mt-8 self-start text-sm ${authLinkClass}`}>
        {t("back")}
      </Link>
    </>
  );
}
