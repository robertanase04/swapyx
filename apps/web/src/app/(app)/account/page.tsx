import {
  ArrowRight,
  BadgeCheck,
  Coins,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccountList } from "@/components/account/account-nav";
import { Pill } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import {
  account,
  security,
  verificationSteps,
  wallet,
} from "@/modules/account";

export const metadata: Metadata = { title: "Account · Swapyx" };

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

export default function AccountOverview() {
  const held = wallet.held.reduce((sum, hold) => sum + hold.amount, 0);
  const verified = verificationSteps.filter(
    (step) => step.status === "verified",
  ).length;
  const required = verificationSteps.filter(
    (step) => step.status !== "optional",
  ).length;
  const securityChecks = [
    true,
    security.twoFactor,
    security.passkeys.length > 0,
    true,
  ];
  const securityScore = securityChecks.filter(Boolean).length;
  const completeness = 80;

  const todo = [
    !security.twoFactor && {
      icon: ShieldAlert,
      title: "Turn on two-step sign-in",
      body: "A code from your phone stops anyone who learns your password.",
      href: "/account/security#two-factor",
    },
    {
      icon: BadgeCheck,
      title: "Verify your ID",
      body: "Verified members get more answers and can join verified-only swaps.",
      href: "/account/verification",
    },
    !account.private.emergencyContact && {
      icon: Sparkles,
      title: "Add an emergency contact",
      body: "We only use it if something goes wrong during a stay.",
      href: "/account/profile#private",
    },
  ].filter(Boolean) as {
    icon: typeof ShieldAlert;
    title: string;
    body: string;
    href: string;
  }[];

  return (
    <>
      <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-white sm:p-8">
        <div className="flex items-center gap-4">
          <Avatar
            initials={account.initials}
            tone={account.tone}
            className="size-14 text-lg ring-white/20"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Hi, {account.displayName}
            </h1>
            <p className="text-white/70">Member since {account.memberSince}</p>
          </div>
          <div className="relative hidden sm:block">
            <Ring value={completeness} />
            <span className="absolute inset-0 flex items-center justify-center font-display text-sm font-bold">
              {completeness}%
            </span>
          </div>
        </div>
        <p className="mt-5 max-w-[52ch] text-white/80">
          Your account is {completeness}% set up. Finish the steps below to get
          more swap answers.
        </p>
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Link
          href="/account/wallet"
          className="rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Coins className="size-4" aria-hidden /> Points
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {wallet.total.toLocaleString("en")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {held.toLocaleString("en")} set aside for a stay
          </p>
        </Link>
        <Link
          href="/account/verification"
          className="rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <BadgeCheck className="size-4" aria-hidden /> Verification
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {verified}
            <span className="text-lg text-muted-foreground">/{required}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">ID check is next</p>
        </Link>
        <Link
          href="/account/security"
          className="rounded-2xl bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <ShieldAlert className="size-4" aria-hidden /> Security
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
              {securityScore < securityChecks.length
                ? "Could be stronger"
                : "Strong"}
            </Pill>
          </p>
        </Link>
      </div>

      {todo.length > 0 && (
        <section className="mt-8" aria-labelledby="todo-title">
          <h2 id="todo-title" className="text-xl font-bold tracking-tight">
            Recommended for you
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
