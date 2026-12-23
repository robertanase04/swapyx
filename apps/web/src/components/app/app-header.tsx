import { Coins, House, Wrench } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { Wordmark } from "@/components/landing/wordmark";
import type { Member } from "@/modules/account";
import { Avatar } from "./avatar";
import { DesktopNav } from "./app-nav";
import { LanguageSelect } from "./language-select";

export function AppHeader({ member }: { member: Member | null }) {
  const t = useTranslations("nav");
  const format = useFormatter();
  const toDo = member
    ? member.openReports +
      member.openHomeChecks +
      member.openCalls +
      member.openWithdrawals
    : 0;
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex items-center gap-8">
          <Link
            href={member ? "/home" : "/explore"}
            aria-label={t(member ? "start" : "home")}
          >
            <Wordmark />
          </Link>
          <DesktopNav
            signedIn={member !== null}
            swaps={member?.waiting}
            messages={member?.unread}
          />
        </div>
        {member ? (
          <div className="flex items-center gap-2 sm:gap-3">
            {member.isStaff && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold tabular-nums transition hover:bg-accent-soft/70"
              >
                <Wrench className="size-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Admin</span>
                {toDo > 0 && toDo}
              </Link>
            )}
            <Link
              href="/account/wallet"
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary tabular-nums transition hover:bg-primary/15"
            >
              <Coins className="size-4" aria-hidden />
              {format.number(member.points.available)}
              <span className="sr-only">{t("points")}</span>
            </Link>
            <Link
              href="/account/homes"
              className="hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition hover:bg-secondary sm:inline-flex"
            >
              <House className="size-4" aria-hidden />
              {t("yourHomes", { count: Math.max(1, member.homes.length) })}
            </Link>
            <Link
              href="/account"
              aria-label={t("yourAccount")}
              className="rounded-full"
            >
              <Avatar
                photo={member.photo}
                initials={member.initials}
                tone={member.tone}
                className="size-9"
              />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-1 sm:gap-2">
            {/* Phones have no room: there it is in the footer and on sign-in. */}
            <LanguageSelect compact className="hidden sm:block" />
            <Link
              href="/sign-in"
              className="rounded-full px-2.5 py-2 text-sm font-semibold whitespace-nowrap transition hover:bg-secondary sm:px-3.5"
            >
              {t("signIn")}
            </Link>
            <Link
              href="/sign-up"
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold whitespace-nowrap text-primary-foreground transition hover:bg-primary/90"
            >
              {t("join")}
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
