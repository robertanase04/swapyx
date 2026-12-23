import { Coins, Flag, House } from "lucide-react";
import Link from "next/link";
import { Wordmark } from "@/components/landing/wordmark";
import type { Member } from "@/modules/account";
import { Avatar } from "./avatar";
import { DesktopNav } from "./app-nav";

export function AppHeader({ member }: { member: Member | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex items-center gap-8">
          <Link href="/explore" aria-label="Swapyx, explore homes">
            <Wordmark />
          </Link>
          <DesktopNav swaps={member?.waiting} messages={member?.unread} />
        </div>
        {member ? (
          <div className="flex items-center gap-2 sm:gap-3">
            {member.isStaff && (
              <Link
                href="/admin/reports"
                className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold tabular-nums transition hover:bg-accent-soft/70"
              >
                <Flag className="size-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Reports</span>
                {member.openReports > 0 && member.openReports}
              </Link>
            )}
            <Link
              href="/account/wallet"
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary tabular-nums transition hover:bg-primary/15"
            >
              <Coins className="size-4" aria-hidden />
              {member.points.available.toLocaleString("en")}
              <span className="sr-only">points</span>
            </Link>
            <Link
              href="/account/homes"
              className="hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition hover:bg-secondary sm:inline-flex"
            >
              <House className="size-4" aria-hidden />
              {member.homes.length > 1 ? "Your homes" : "Your home"}
            </Link>
            <Link
              href="/account"
              aria-label="Your account"
              className="rounded-full"
            >
              <Avatar
                initials={member.initials}
                tone={member.tone}
                className="size-9"
              />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/sign-in"
              className="rounded-full px-3.5 py-2 text-sm font-semibold transition hover:bg-secondary"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              Join
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
