import { BadgeCheck, Coins } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { cn } from "cn";
import { Avatar } from "@/components/app/avatar";
import { AddHome, HomePanel } from "@/components/hosting/home-panel";
import {
  getLedger,
  getOwnHomes,
  getProfile,
  getVerification,
} from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profile");
  return { title: `${t("publicTitle")} · Swapyx` };
}

export default async function ProfilePage() {
  const member = await requireMember("/profile");
  const t = await getTranslations("profile");
  const overview = await getTranslations("overview");
  const format = await getFormatter();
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
          photo={member.photo}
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
                aria-label={t("verified")}
              />
            )}
          </h1>
          <p className="text-muted-foreground">
            {[profile?.work, member.homes[0]?.city]
              .filter(Boolean)
              .join(" · ") || t("empty")}
          </p>
        </div>
      </div>
      {profile?.bio && <p className="mt-5 max-w-[65ch]">{profile.bio}</p>}

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          {homes.map((home) => (
            <HomePanel key={home.id} home={home} />
          ))}
          <AddHome first={homes.length === 0} />
        </div>

        <section
          aria-labelledby="points-title"
          className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-card sm:p-6"
        >
          <h2
            id="points-title"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/80"
          >
            <Coins className="size-4" aria-hidden /> {overview("points")}
          </h2>
          <p className="mt-2 font-display text-6xl font-bold tabular-nums">
            {format.number(member.points.available)}
          </p>
          {ledger.length > 0 && (
            <>
              <p className="mt-6 text-sm font-semibold text-white/80">
                {t("recent")}
              </p>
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
                      {format.number(Math.abs(entry.amount))}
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
            {t("openWallet")}
          </Link>
        </section>
      </div>
    </main>
  );
}
