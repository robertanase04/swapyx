import { useTranslations } from "next-intl";
import Link from "next/link";
import { cn } from "cn";
import { LanguageSelect } from "@/components/app/language-select";
import { HomeCover } from "@/components/brand/home-cover";
import { Wordmark } from "@/components/landing/wordmark";
import type { CoverScene } from "@/modules/listings";

/**
 * The page around signing in, joining and the first steps: the form on the
 * left, a home's cover on the right on large screens.
 */
export function AuthShell({
  scene,
  aside,
  wide = false,
  children,
}: {
  scene: CoverScene;
  /** Sits over the bottom of the cover. */
  aside?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("nav");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-5 py-5 sm:px-8 lg:px-14">
        <div className="flex items-center justify-between gap-4">
          <Link href="/explore" aria-label={t("home")}>
            <Wordmark />
          </Link>
          <LanguageSelect compact />
        </div>
        <main
          className={cn(
            "mx-auto flex w-full flex-1 flex-col justify-center py-12",
            wide ? "max-w-lg" : "max-w-sm",
          )}
        >
          {children}
        </main>
      </div>
      <div className="hidden p-3 pl-0 lg:block">
        <div className="sticky top-3 h-[calc(100dvh-1.5rem)] overflow-hidden rounded-2xl">
          <HomeCover scene={scene} className="h-full w-full" />
          {aside && (
            <div className="absolute inset-x-6 bottom-6 mx-auto max-w-md rounded-2xl bg-card p-6 shadow-lift">
              {aside}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuthHeading({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <h1 className="text-4xl font-bold tracking-[-0.03em]">{title}</h1>
      {children && <p className="mt-2 text-muted-foreground">{children}</p>}
    </>
  );
}

export const authLinkClass =
  "font-semibold text-primary underline-offset-4 hover:underline";
