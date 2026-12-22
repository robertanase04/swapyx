"use client";

import { ArrowLeftRight, Compass, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const items = [
  {
    href: "/explore",
    label: "Explore",
    icon: Compass,
    match: ["/explore", "/homes"],
  },
  { href: "/swaps", label: "Swaps", icon: ArrowLeftRight, match: ["/swaps"] },
  {
    href: "/account",
    label: "Account",
    icon: UserRound,
    match: ["/account", "/profile"],
  },
];

function useActive() {
  const pathname = usePathname();
  // A member's own home under edit belongs to their account, not to search.
  const editing = /^\/homes\/(new|[^/]+\/edit)(\/|$)/.test(pathname);
  const path = editing ? "/account/homes" : pathname;
  return (match: string[]) => match.some((start) => path.startsWith(start));
}

/** Text links in the desktop header. */
export function DesktopNav() {
  const isActive = useActive();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items.map((item) => {
        const active = isActive(item.match);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-ink text-white"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Tab bar fixed to the bottom of small screens, like a native app. */
export function MobileTabBar({ badge }: { badge?: number }) {
  const isActive = useActive();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-3">
        {items.map((item) => {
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
                  {item.href === "/swaps" && badge ? (
                    <span className="absolute -top-1 -right-2 flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-ink">
                      {badge}
                    </span>
                  ) : null}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
