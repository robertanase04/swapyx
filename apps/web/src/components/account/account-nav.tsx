"use client";

import {
  BadgeCheck,
  Bell,
  ChevronRight,
  Crown,
  History,
  House,
  LayoutGrid,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { SignOutButton } from "./sign-out-button";

/** `name` is also the key of its texts: "wallet" and "walletHint". */
export const accountSections = [
  {
    href: "/account",
    name: "overview",
    icon: LayoutGrid,
  },
  {
    href: "/account/homes",
    name: "homes",
    icon: House,
  },
  {
    href: "/account/profile",
    name: "profile",
    icon: UserRound,
  },
  {
    href: "/account/verification",
    name: "verification",
    icon: BadgeCheck,
  },
  {
    href: "/account/security",
    name: "security",
    icon: ShieldCheck,
  },
  {
    href: "/account/membership",
    name: "membership",
    icon: Crown,
  },
  {
    href: "/account/wallet",
    name: "wallet",
    icon: Wallet,
  },
  {
    href: "/account/history",
    name: "history",
    icon: History,
  },
  {
    href: "/account/notifications",
    name: "notifications",
    icon: Bell,
  },
  {
    href: "/account/preferences",
    name: "preferences",
    icon: SlidersHorizontal,
  },
  {
    href: "/account/privacy",
    name: "privacy",
    icon: Lock,
  },
] as const;

/** Sidebar on wide screens. */
export function AccountSidebar() {
  const t = useTranslations("account");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("navLabel")}
      className="sticky top-24 hidden self-start md:block"
    >
      <ul className="space-y-0.5">
        {accountSections.map(({ href, name, icon: Icon }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-card text-ink shadow-card"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                )}
              >
                <Icon
                  className={cn("size-[18px]", active && "text-primary")}
                  aria-hidden
                />
                {t(name)}
              </Link>
            </li>
          );
        })}
        <li className="mt-2 border-t pt-2">
          <SignOutButton className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground disabled:opacity-50" />
        </li>
      </ul>
    </nav>
  );
}

/** Settings list for phones, shown on the overview, like a native app. */
export function AccountList() {
  const t = useTranslations("account");
  return (
    <nav aria-label={t("navLabel")} className="md:hidden">
      <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card">
        {accountSections.slice(1).map(({ href, name, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 px-4 py-3.5 active:bg-secondary"
            >
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block font-medium">{t(name)}</span>
                <span className="block text-xs text-muted-foreground">
                  {t(`${name}Hint`)}
                </span>
              </span>
              <ChevronRight
                className="size-4 text-muted-foreground"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
      <SignOutButton className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-card px-4 py-3.5 font-medium shadow-card disabled:opacity-50" />
    </nav>
  );
}
