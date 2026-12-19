import { Coins, Plus } from "lucide-react";
import Link from "next/link";
import { Wordmark } from "@/components/landing/wordmark";
import { currentUser } from "@/modules/listings";
import { Avatar } from "./avatar";
import { DesktopNav } from "./app-nav";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex items-center gap-8">
          <Link href="/explore" aria-label="Swapyx, explore homes">
            <Wordmark />
          </Link>
          <DesktopNav />
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/account/wallet"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary tabular-nums transition hover:bg-primary/15"
          >
            <Coins className="size-4" aria-hidden />
            {currentUser.points.toLocaleString("en")}
            <span className="sr-only">points</span>
          </Link>
          <Link
            href="/profile"
            className="hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition hover:bg-secondary sm:inline-flex"
          >
            <Plus className="size-4" aria-hidden />
            Your home
          </Link>
          <Link
            href="/account"
            aria-label="Your account"
            className="rounded-full"
          >
            <Avatar
              initials={currentUser.initials}
              tone={currentUser.tone}
              className="size-9"
            />
          </Link>
        </div>
      </div>
    </header>
  );
}
