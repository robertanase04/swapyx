import { useTranslations } from "next-intl";
import { Wordmark } from "@/components/landing/wordmark";
import { SiteFooter } from "@/components/legal/site-footer";
import { SiteLink } from "@/i18n/site-link";

export default function LegalLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const t = useTranslations("legal");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border/70 bg-background/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <SiteLink href="/" aria-label={t("home")}>
            <Wordmark />
          </SiteLink>
          <nav className="flex items-center gap-5 text-sm font-medium">
            <SiteLink href="/help" className="hover:text-primary">
              {t("help")}
            </SiteLink>
            <SiteLink href="/legal" className="hover:text-primary">
              {t("title")}
            </SiteLink>
            <SiteLink
              href="/explore"
              className="rounded-full bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
            >
              {t("open")}
            </SiteLink>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter narrow />
    </div>
  );
}
