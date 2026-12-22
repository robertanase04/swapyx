import { BadgeCheck, Check, Circle, Coins, House } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { ComingSoon, Pill, actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { WifiBadge } from "@/components/app/wifi-badge";
import { HomeCover } from "@/components/brand/home-cover";
import {
  getLedger,
  getOwnHomes,
  getProfile,
  getVerification,
} from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { coverFor } from "@/modules/search";

export const metadata: Metadata = { title: "Your profile · Swapyx" };

const statusLabels = {
  draft: "Draft, not in search",
  published: "Published",
  paused: "Paused, not in search",
  archived: "Archived",
};

type Home = Awaited<ReturnType<typeof getOwnHomes>>[number];

function HomePanel({ home }: { home: Home }) {
  const checklist = [
    { label: "Description", done: home.description.length > 0 },
    { label: "Wi-Fi test", done: home.wifi_tested_at !== null },
    { label: "Your workspace", done: Boolean(home.workspace_note) },
    { label: "House rules", done: home.house_rules.length > 0 },
  ];
  const done = checklist.filter((item) => item.done).length;

  return (
    <section
      aria-labelledby={`home-${home.id}`}
      className="overflow-hidden rounded-2xl bg-card shadow-card"
    >
      <HomeCover scene={coverFor(home.id)} className="aspect-[16/9] w-full" />
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Pill tone={home.status === "published" ? "good" : "neutral"}>
              {statusLabels[home.status]}
            </Pill>
            <h2
              id={`home-${home.id}`}
              className="mt-2 font-display text-2xl font-semibold"
            >
              {home.title}
            </h2>
            <p className="mt-1 text-muted-foreground">
              {[home.neighborhood, home.city].filter(Boolean).join(", ")}
            </p>
          </div>
          {home.status === "published" && (
            <Link
              href={`/homes/${home.id}`}
              className={actionClass("outline", "shrink-0")}
            >
              See it
            </Link>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {home.wifi_mbps !== null && <WifiBadge mbps={home.wifi_mbps} />}
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">
            {home.points_per_night} pts/night
          </span>
        </div>
        <div className="mt-6 rounded-xl bg-secondary/60 p-4">
          <div className="flex items-center justify-between text-sm">
            <p className="font-semibold">What guests look for</p>
            <p className="text-muted-foreground">
              {done} of {checklist.length}
            </p>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {checklist.map((item) => (
              <li key={item.label} className="flex items-center gap-2 text-sm">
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
  );
}

export default async function ProfilePage() {
  const member = await requireMember("/profile");
  const [{ profile }, homes, verification, ledger] = await Promise.all([
    getProfile(member.id),
    getOwnHomes(member.id),
    getVerification(member.id),
    getLedger(member.id, 5),
  ]);

  return (
    <main className="mx-auto w-full max-w-6xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <div className="flex items-center gap-4">
        <Avatar
          initials={member.initials}
          tone={member.tone}
          className="size-16 text-xl"
        />
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight sm:text-4xl">
            {member.name}
            {verification.identity.status === "verified" && (
              <BadgeCheck
                className="size-6 text-primary"
                aria-label="ID verified"
              />
            )}
          </h1>
          <p className="text-muted-foreground">
            {[profile?.work, member.homes[0]?.city]
              .filter(Boolean)
              .join(" · ") || "Your profile is still empty"}
          </p>
        </div>
      </div>
      {profile?.bio && <p className="mt-5 max-w-[65ch]">{profile.bio}</p>}

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          {homes.map((home) => (
            <HomePanel key={home.id} home={home} />
          ))}
          {homes.length === 0 && (
            <section className="rounded-2xl border border-dashed bg-card px-5 py-12 text-center">
              <House
                className="mx-auto size-8 text-muted-foreground"
                aria-hidden
              />
              <h2 className="mt-3 font-display text-xl font-semibold">
                You haven&apos;t added a home
              </h2>
              <p className="mt-1 mb-4 text-muted-foreground">
                With a home you can swap directly and earn points by hosting.
              </p>
              <ComingSoon />
            </section>
          )}
        </div>

        <section
          aria-labelledby="points-title"
          className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-card sm:p-6"
        >
          <h2
            id="points-title"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/80"
          >
            <Coins className="size-4" aria-hidden /> Points
          </h2>
          <p className="mt-2 font-display text-6xl font-bold tabular-nums">
            {member.points.available.toLocaleString("en")}
          </p>
          {ledger.length > 0 && (
            <>
              <p className="mt-6 text-sm font-semibold text-white/80">Recent</p>
              <ul className="mt-2 divide-y divide-white/15 rounded-xl bg-white/[0.08]">
                {ledger.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <span className="flex-1">
                      <span className="block text-sm font-semibold">
                        {entry.label}
                      </span>
                      <span className="block text-xs text-white/70">
                        {entry.detail}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        entry.amount < 0 && "text-white/80",
                      )}
                    >
                      {entry.amount > 0 ? "+" : "−"}
                      {Math.abs(entry.amount).toLocaleString("en")}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Link
            href="/account/wallet"
            className="mt-4 inline-block text-sm font-semibold underline-offset-4 hover:underline"
          >
            Open your wallet
          </Link>
        </section>
      </div>
    </main>
  );
}
