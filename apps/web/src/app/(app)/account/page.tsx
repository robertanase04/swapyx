import {
  ArrowRight,
  BadgeCheck,
  Coins,
  Crown,
  House,
  Phone,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { AccountList } from "@/components/account/account-nav";
import { Pill, PlanPill } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { datesIn } from "@/lib/dates";
import {
  getOwnHomes,
  getProfile,
  getSecurity,
  getVerification,
  getWallet,
} from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { editorPath } from "@/modules/hosting";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("navLabel")} · Swapyx` };
}

function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden>
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        className="text-white/15"
      />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * c} ${c}`}
        className="text-accent"
      />
    </svg>
  );
}

export default async function AccountOverview() {
  const member = await requireMember("/account");
  const t = await getTranslations("overview");
  const sections = await getTranslations("account");
  const format = await getFormatter();
  const dates = datesIn(await getLocale());
  const [{ profile, personal }, verification, security, homes, { plan }] =
    await Promise.all([
      getProfile(member.id),
      getVerification(member.id),
      getSecurity(member.id, null),
      getOwnHomes(member.id),
      getWallet(member.id),
    ]);

  const checks = [
    verification.email.verified,
    verification.phone.verified,
    verification.identity.status === "verified",
    verification.home.status === "verified",
  ];
  const verified = checks.filter(Boolean).length;
  const securityChecks = [
    security.hasPassword,
    security.twoFactor,
    security.passkeys.length > 0,
    security.emailVerified,
  ];
  const securityScore = securityChecks.filter(Boolean).length;
  const setUp = [
    profile?.bio,
    profile?.work,
    profile?.languages.length,
    profile?.wantsToVisit.length,
    personal?.phone,
    homes.some((home) => home.status === "published"),
    verification.identity.status === "verified",
  ];
  const completeness = Math.round(
    (setUp.filter(Boolean).length / setUp.length) * 100,
  );

  // Only things the member can do today.
  const draft = homes.find((home) => home.status === "draft");
  const todo = [
    (draft || homes.length === 0) && {
      icon: House,
      title: t(draft ? "finishHome" : "addHome"),
      body: draft ? t("draftBody", { city: draft.city }) : t("addHomeBody"),
      href: draft ? editorPath(draft.id) : "/homes/new",
    },
    !(profile?.bio && profile.work) && {
      icon: Sparkles,
      title: t("aboutTitle"),
      body: t("aboutBody"),
      href: "/account/profile",
    },
    !personal?.phone && {
      icon: Phone,
      title: t("phoneTitle"),
      body: t("phoneBody"),
      href: "/account/profile#private",
    },
  ].filter(Boolean) as {
    icon: typeof Phone;
    title: string;
    body: string;
    href: string;
  }[];

  return (
    <>
      {member.deleteAfter && (
        <p className="mb-4 rounded-2xl bg-warning-soft px-5 py-4 text-warning">
          {t.rich("closes", {
            date: dates.date(member.deleteAfter),
            link: (words) => (
              <Link
                href="/account/privacy#close"
                className="font-semibold underline underline-offset-2"
              >
                {words}
              </Link>
            ),
          })}
        </p>
      )}
      <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-white sm:p-8">
        <div className="flex items-center gap-4">
          <Avatar
            photo={member.photo}
            initials={member.initials}
            tone={member.tone}
            className="size-14 text-lg ring-white/20"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("hi", { name: member.name })}
            </h1>
            <p className="text-white/70">
              {t("memberSince", { date: dates.month(member.joinedAt) })}
            </p>
          </div>
          <div className="relative hidden sm:block">
            <Ring value={completeness} />
            <span className="absolute inset-0 flex items-center justify-center font-display text-sm font-bold">
              {completeness}%
            </span>
          </div>
        </div>
        <p className="mt-5 max-w-[52ch] text-white/80">
          {completeness === 100
            ? t("allSet")
            : t("setUp", { percent: completeness })}
        </p>
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Link
          href="/account/wallet"
          className="rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Coins className="size-4" aria-hidden /> {t("points")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {format.number(member.points.available)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {member.points.held > 0
              ? t("held", { held: member.points.held })
              : t("ready")}
          </p>
        </Link>
        <Link
          href="/account/verification"
          className="rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <BadgeCheck className="size-4" aria-hidden />{" "}
            {sections("verification")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {verified}
            <span className="text-lg text-muted-foreground">
              /{checks.length}
            </span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              (
                {
                  verified: "idVerified",
                  pending: "idPending",
                  rejected: "idRejected",
                  none: "idNone",
                } as const
              )[verification.identity.status],
            )}
          </p>
        </Link>
        <Link
          href="/account/security"
          className="rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <ShieldAlert className="size-4" aria-hidden /> {t("security")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {securityScore}
            <span className="text-lg text-muted-foreground">
              /{securityChecks.length}
            </span>
          </p>
          <p className="mt-1">
            <Pill
              tone={securityScore < securityChecks.length ? "warn" : "good"}
            >
              {t(securityScore < securityChecks.length ? "weak" : "strong")}
            </Pill>
          </p>
        </Link>
      </div>

      <Link
        href="/account/membership"
        className="group mt-4 flex items-center gap-4 rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink">
          <Crown className="size-5 text-accent" aria-hidden />
        </span>
        <span className="flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {sections("membership")} <PlanPill plan={plan} />
          </span>
          <span className="block text-sm text-muted-foreground">
            {t(plan.pastDue ? "pastDue" : plan.pro ? "seePlan" : "seePro")}
          </span>
        </span>
        <ArrowRight
          className="size-5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground"
          aria-hidden
        />
      </Link>

      {todo.length > 0 && (
        <section className="mt-8" aria-labelledby="todo-title">
          <h2 id="todo-title" className="text-xl font-bold tracking-tight">
            {t("recommended")}
          </h2>
          <ul className="mt-3 space-y-2">
            {todo.map(({ icon: Icon, title, body, href }) => (
              <li key={title}>
                <Link
                  href={href}
                  className="group flex items-center gap-4 rounded-2xl bg-card p-4 shadow-card transition hover:shadow-lift"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-sm text-muted-foreground">
                      {body}
                    </span>
                  </span>
                  <ArrowRight
                    className="size-5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8">
        <AccountList />
      </div>
    </>
  );
}
