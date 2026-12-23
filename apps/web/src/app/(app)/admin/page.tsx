import { COVERAGE_LIMIT_MONTHS, siteNumbers } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { ChevronRight, Flag, House, Undo2, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { Panel, Pill } from "@/components/account/ui";
import { adminPage, adminTitle, Fact } from "@/components/admin/ui";
import { requireStaff } from "@/modules/auth/server";
import { membershipIsRequired } from "@/modules/billing/server";

export const metadata: Metadata = { title: "Admin · Swapyx" };

const number = (value: number) => value.toLocaleString("en");

export default async function AdminPage() {
  const member = await requireStaff("/admin");
  const site = await siteNumbers(getDb());
  const { coverage } = site;
  const waiting = [
    {
      href: "/admin/homes",
      icon: House,
      label: "Homes to verify",
      count: member.openHomeChecks,
    },
    {
      href: "/admin/calls",
      icon: Video,
      label: "ID video calls",
      count: member.openCalls,
    },
    {
      href: "/admin/reports",
      icon: Flag,
      label: "Reports to decide",
      count: member.openReports,
    },
    {
      href: "/admin/withdrawals",
      icon: Undo2,
      label: "Withdrawals to settle",
      count: member.openWithdrawals,
    },
  ];

  return (
    <main className={adminPage}>
      <h1 className={adminTitle}>Overview</h1>

      <h2 className="mt-8 font-display text-xl font-semibold">
        Waiting for you
      </h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {waiting.map(({ href, icon: Icon, label, count }) => (
          <li key={href}>
            <Link
              href={href}
              className={cn(
                "flex items-center gap-4 rounded-2xl bg-card p-5 shadow-card transition hover:bg-secondary/60",
                count === 0 && "text-muted-foreground",
              )}
            >
              <Icon className="size-6 shrink-0" aria-hidden />
              <span className="flex-1 font-medium">{label}</span>
              <span className="font-display text-3xl font-bold tabular-nums">
                {count}
              </span>
              <ChevronRight
                className="size-4 text-muted-foreground"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-8 grid items-start gap-6 md:grid-cols-2">
        <Panel title="Members and homes">
          <dl className="divide-y">
            <Fact label="Active members">{number(site.members)}</Fact>
            <Fact label="Joined in the last 7 days">
              {number(site.newMembers)}
            </Fact>
            <Fact label="Public homes">{number(site.publicHomes)}</Fact>
            <Fact label="Of them verified">{number(site.verifiedHomes)}</Fact>
          </dl>
        </Panel>
        <Panel title="Swaps">
          <dl className="divide-y">
            <Fact label="Requests waiting for an answer">
              {number(site.openRequests)}
            </Fact>
            <Fact label="Agreed, not finished">{number(site.agreedStays)}</Fact>
            <Fact label="Finished">{number(site.finishedSwaps)}</Fact>
          </dl>
        </Panel>
        <Panel
          title="Memberships"
          description={
            membershipIsRequired()
              ? undefined
              : "Not required yet: anyone can publish and swap."
          }
        >
          <dl className="divide-y">
            <Fact label="Paid">{number(site.memberships.paid)}</Fact>
            <Fact label="In the trial">{number(site.memberships.trial)}</Fact>
            <Fact label="Free months, first homes">
              {number(site.memberships.free)}
            </Fact>
          </dl>
        </Panel>
        <Panel
          title="Points"
          description="How long the homes on offer would need to honour every point."
          action={
            <Pill tone={coverage.tooHigh ? "warn" : "good"}>
              {coverage.tooHigh ? "Too many points" : "Fine"}
            </Pill>
          }
        >
          <dl className="divide-y">
            <Fact label="Months of nights needed">
              {coverage.months === null
                ? "No home takes points"
                : coverage.months.toFixed(1)}
            </Fact>
            <Fact label="Act from">{COVERAGE_LIMIT_MONTHS} months</Fact>
            <Fact label="Points members hold">{number(coverage.points)}</Fact>
          </dl>
        </Panel>
      </div>
    </main>
  );
}
