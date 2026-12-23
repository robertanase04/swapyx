"use client";

import {
  ArrowLeftRight,
  Compass,
  House,
  MessageCircle,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const items = [
  { href: "/home", label: "start", icon: House, match: ["/home"] },
  {
    href: "/explore",
    label: "explore",
    icon: Compass,
    match: ["/explore", "/homes"],
  },
  { href: "/swaps", label: "swaps", icon: ArrowLeftRight, match: ["/swaps"] },
  {
    href: "/messages",
    label: "messages",
    icon: MessageCircle,
    match: ["/messages"],
  },
  {
    href: "/account",
    label: "account",
    icon: UserRound,
    match: ["/account", "/profile"],
  },
] as const;

function useActive() {
  const pathname = usePathname();
  // A member's own home under edit belongs to their account, not to search.
  const editing = /^\/homes\/(new|[^/]+\/edit)(\/|$)/.test(pathname);
  const path = editing ? "/account/homes" : pathname;
  return (match: readonly string[]) =>
    // "/homes" is not under "/home".
    match.some((start) => path === start || path.startsWith(`${start}/`));
}

/** Whether there is a member, and what waits for them behind a tab. */
type Props = { signedIn: boolean; swaps?: number; messages?: number };

/** The start page is about the member, so visitors don't see it. */
const itemsFor = (signedIn: boolean) =>
  items.filter((item) => signedIn || item.href !== "/home");

const countFor = (href: string, counts: Props) =>
  (href === "/swaps" && counts.swaps) ||
  (href === "/messages" && counts.messages) ||
  0;

function CountBadge({
  count,
  className,
}: {
  count: number;
  className: string;
}) {
  const t = useTranslations("nav");
  if (count === 0) return null;
  return (
    <span
      className={cn(
        "flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-none font-bold text-ink tabular-nums",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {t("new")}</span>
    </span>
  );
}

/** Messages fills the window like a chat app, so the footer steps aside. */
export function HideInMessages({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/messages") ? null : children;
}

/** Text links in the desktop header. */
export function DesktopNav(counts: Props) {
  const t = useTranslations("nav");
  const isActive = useActive();
  return (
    <nav aria-label={t("main")} className="hidden items-center gap-1 md:flex">
      {itemsFor(counts.signedIn).map((item) => {
        const active = isActive(item.match);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-ink text-white"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {t(item.label)}
            <CountBadge count={countFor(item.href, counts)} className="" />
          </Link>
        );
      })}
    </nav>
  );
}

/** Tab bar fixed to the bottom of small screens, like a native app. */
export function MobileTabBar(counts: Props) {
  const t = useTranslations("nav");
  const isActive = useActive();
  // An open conversation needs the bottom of the screen for writing.
  if (usePathname().startsWith("/messages/")) return null;
  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {itemsFor(counts.signedIn).map((item) => {
          const active = isActive(item.match);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon
                    className="size-[22px]"
                    aria-hidden
                    strokeWidth={active ? 2.4 : 2}
                  />
                  <CountBadge
                    count={countFor(item.href, counts)}
                    className="absolute -top-1 left-3.5"
                  />
                </span>
                {t(item.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
