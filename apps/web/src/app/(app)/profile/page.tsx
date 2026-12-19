import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Circle,
  Coins,
  Pencil,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { Avatar } from "@/components/app/avatar";
import { WifiBadge } from "@/components/app/wifi-badge";
import { HomeCover } from "@/components/brand/home-cover";
import { currentUser, myHome } from "@/modules/listings";

export const metadata: Metadata = { title: "Your profile · Swapyx" };

const ledger = [
  {
    label: "Hosted Mira from Berlin",
    detail: "14 nights",
    amount: 700,
    when: "Nov 2026",
  },
  {
    label: "Welcome bonus",
    detail: "For completing your home",
    amount: 250,
    when: "Oct 2026",
  },
  {
    label: "Stayed in Canggu",
    detail: "8 nights",
    amount: -320,
    when: "Sep 2026",
  },
  {
    label: "Hosted Tom from Melbourne",
    detail: "12 nights + 10 for a review",
    amount: 610,
    when: "Aug 2026",
  },
];

const checklist = [
  { label: "Photos of every room", done: true },
  { label: "Desk photo and Wi-Fi test", done: true },
  { label: "Free months and stay length", done: true },
  { label: "House rules", done: true },
  { label: "ID verification", done: false },
];

export default function ProfilePage() {
  const done = checklist.filter((item) => item.done).length;
  const share = Math.round((done / checklist.length) * 100);

  return (
    <main className="mx-auto w-full max-w-6xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <div className="flex items-center gap-4">
        <Avatar
          initials={currentUser.initials}
          tone={currentUser.tone}
          className="size-16 text-xl"
        />
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight sm:text-4xl">
            {currentUser.name}
            <BadgeCheck
              className="size-6 text-primary"
              aria-label="Verified email"
            />
          </h1>
          <p className="text-muted-foreground">
            {myHome.host.work} · {currentUser.city} · {myHome.host.swaps} swaps
          </p>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section
          aria-labelledby="home-title"
          className="overflow-hidden rounded-2xl bg-card shadow-card"
        >
          <HomeCover scene={myHome.cover} className="aspect-[16/9] w-full" />
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-primary">Your home</p>
                <h2
                  id="home-title"
                  className="mt-1 font-display text-2xl font-semibold"
                >
                  {myHome.title}
                </h2>
                <p className="mt-1 text-muted-foreground">
                  {myHome.neighborhood}, {myHome.city}
                </p>
              </div>
              <Link
                href={`/homes/${myHome.id}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium hover:bg-secondary"
              >
                <Pencil className="size-4" aria-hidden /> Edit
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <WifiBadge mbps={myHome.wifiMbps} />
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">
                {myHome.workspace}
              </span>
            </div>

            <div className="mt-6 rounded-xl bg-secondary/60 p-4">
              <div className="flex items-center justify-between text-sm">
                <p className="font-semibold">Listing {share}% complete</p>
                <p className="text-muted-foreground">
                  {done} of {checklist.length}
                </p>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-card"
                aria-hidden
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${share}%` }}
                />
              </div>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {checklist.map((item) => (
                  <li
                    key={item.label}
                    className={cn(
                      "flex items-center gap-2 text-sm",
                      !item.done && "font-semibold",
                    )}
                  >
                    {item.done ? (
                      <Check className="size-4 text-success" aria-hidden />
                    ) : (
                      <Circle className="size-4 text-accent" aria-hidden />
                    )}
                    {item.label}
                    <span className="sr-only">
                      {item.done ? ", done" : ", to do"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          id="points"
          aria-labelledby="points-title"
          className="scroll-mt-24 rounded-2xl bg-primary p-5 text-primary-foreground shadow-card sm:p-6"
        >
          <p
            id="points-title"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/80"
          >
            <Coins className="size-4" aria-hidden /> Points
          </p>
          <p className="mt-2 font-display text-6xl font-bold tabular-nums">
            {currentUser.points.toLocaleString("en")}
          </p>
          <p className="mt-1 text-white/80">
            About 3 weeks in Lisbon, or 5 in Tbilisi.
          </p>
          <p className="mt-6 text-sm font-semibold text-white/80">Recent</p>
          <ul className="mt-2 divide-y divide-white/15 rounded-xl bg-white/[0.08]">
            {ledger.map((entry) => (
              <li
                key={entry.label}
                className="flex items-center gap-3 px-4 py-3"
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full",
                    entry.amount > 0 ? "bg-white/15" : "bg-accent text-ink",
                  )}
                >
                  {entry.amount > 0 ? (
                    <ArrowDownLeft className="size-4" aria-hidden />
                  ) : (
                    <ArrowUpRight className="size-4" aria-hidden />
                  )}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">
                    {entry.label}
                  </span>
                  <span className="block text-xs text-white/70">
                    {entry.detail} · {entry.when}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">
                  {entry.amount > 0 ? "+" : "−"}
                  {Math.abs(entry.amount)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-white/80">
            You earn points for every night you host. Stays with points
            don&apos;t need a direct swap.
          </p>
        </section>
      </div>
    </main>
  );
}
