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
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { SignOutButton } from "./sign-out-button";

export const accountSections = [
  {
    href: "/account",
    label: "Overview",
    icon: LayoutGrid,
    hint: "Your account at a glance",
  },
  {
    href: "/account/homes",
    label: "Your homes",
    icon: House,
    hint: "Details, photos, calendar",
  },
  {
    href: "/account/profile",
    label: "Profile and personal info",
    icon: UserRound,
    hint: "What others see, and what stays private",
  },
  {
    href: "/account/verification",
    label: "Verification",
    icon: BadgeCheck,
    hint: "Email, phone, ID and address",
  },
  {
    href: "/account/security",
    label: "Login and security",
    icon: ShieldCheck,
    hint: "Password, passkeys, 2FA, devices",
  },
  {
    href: "/account/membership",
    label: "Membership",
    icon: Crown,
    hint: "Your plan, and what Swapyx Pro adds",
  },
  {
    href: "/account/wallet",
    label: "Wallet",
    icon: Wallet,
    hint: "Points, payments, invoices",
  },
  {
    href: "/account/history",
    label: "History",
    icon: History,
    hint: "Past swaps, stays and reviews",
  },
  {
    href: "/account/notifications",
    label: "Notifications",
    icon: Bell,
    hint: "What we send, and where",
  },
  {
    href: "/account/preferences",
    label: "Preferences",
    icon: SlidersHorizontal,
    hint: "Language, currency, swap rules",
  },
  {
    href: "/account/privacy",
    label: "Privacy and data",
    icon: Lock,
    hint: "Visibility, your data, closing your account",
  },
] as const;

/** Sidebar on wide screens. */
export function AccountSidebar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Account"
      className="sticky top-24 hidden self-start md:block"
    >
      <ul className="space-y-0.5">
        {accountSections.map(({ href, label, icon: Icon }) => {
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
                {label}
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
  return (
    <nav aria-label="Account" className="md:hidden">
      <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card">
        {accountSections.slice(1).map(({ href, label, hint, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 px-4 py-3.5 active:bg-secondary"
            >
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">
                  {hint}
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
