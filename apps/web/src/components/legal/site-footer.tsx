import type { Messages } from "@swapyx/i18n";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { LanguageSelect } from "@/components/app/language-select";
import { SiteLink } from "@/i18n/site-link";
import { operator } from "@/modules/legal";

type Label = keyof Messages["footer"];

/** A `name` is shown as it is; a `label` is one of the footer's texts. */
const columns: {
  title: { name: string } | { label: Label };
  links: ({ href: string } & ({ name: string } | { label: Label }))[];
}[] = [
  {
    title: { name: "Swapyx" },
    links: [
      { href: "/explore", label: "exploreHomes" },
      { href: "/help", label: "help" },
      { href: "/legal/community", label: "community" },
    ],
  },
  {
    title: { label: "legal" },
    links: [
      { href: "/legal/terms", label: "terms" },
      { href: "/legal/privacy", label: "privacy" },
      { href: "/legal/cookies", label: "cookies" },
      { href: "/legal/cancellations", label: "cancellations" },
      { href: "/legal/points", label: "points" },
      { href: "/withdraw", label: "withdraw" },
    ],
  },
  {
    title: { label: "contact" },
    links: [
      { href: "/legal/report", label: "report" },
      { href: "/legal/notice", label: "notice" },
      { href: `mailto:${operator.supportEmail}`, name: operator.supportEmail },
    ],
  },
];

export function SiteFooter({
  className,
  narrow = false,
}: {
  className?: string;
  /** Match pages that use the narrower 6xl container. */
  narrow?: boolean;
}) {
  const t = useTranslations("footer");
  const text = (one: { name: string } | { label: Label }) =>
    "name" in one ? one.name : t(one.label as "legal");
  const width = narrow ? "max-w-6xl" : "max-w-7xl";
  return (
    <footer className={cn("border-t border-border/70 print:hidden", className)}>
      <div
        className={cn(
          "mx-auto grid w-full gap-8",
          width,
          "px-5 py-10 text-sm sm:grid-cols-2 sm:px-8 md:grid-cols-4",
        )}
      >
        <div>
          <p className="font-display text-lg font-bold">Swapyx</p>
          <p className="mt-2 max-w-[28ch] text-muted-foreground">
            {t("tagline")}
          </p>
          <LanguageSelect className="mt-4" />
        </div>
        {columns.map((column) => (
          <nav key={text(column.title)} aria-label={text(column.title)}>
            <p className="mb-3 font-semibold">{text(column.title)}</p>
            <ul className="space-y-2 text-muted-foreground">
              {column.links.map((link) => (
                <li key={link.href}>
                  <SiteLink href={link.href} className="hover:text-foreground">
                    {text(link)}
                  </SiteLink>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p
        className={cn(
          "mx-auto w-full px-5 pb-8 text-xs text-muted-foreground sm:px-8",
          width,
        )}
      >
        {t("about", { year: String(new Date().getFullYear()) })}{" "}
        <SiteLink
          href="/legal/notice"
          className="underline hover:text-foreground"
        >
          {t("whoRuns")}
        </SiteLink>
      </p>
    </footer>
  );
}
