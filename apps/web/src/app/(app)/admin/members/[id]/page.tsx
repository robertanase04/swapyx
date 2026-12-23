import { getMemberDetail, type MemberDetail } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { reportCategoryLabels } from "@swapyx/validation";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import { Panel, Pill } from "@/components/account/ui";
import {
  CaseForm,
  PointsForm,
  UnverifyButton,
} from "@/components/admin/member-forms";
import {
  AccountState,
  adminPage,
  adminTitle,
  Fact,
} from "@/components/admin/ui";
import { datesIn } from "@/lib/dates";
import { requireStaff } from "@/modules/auth/server";

const dates = datesIn("en");
const number = (value: number) => value.toLocaleString("en");

export const metadata: Metadata = { title: "Member · Swapyx" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function membershipText({ membership }: MemberDetail): string {
  if (membership?.plan === "pro" && membership.status !== "canceled") {
    const until = membership.until && dates.date(membership.until);
    const state =
      membership.status === "trialing"
        ? "Trial"
        : membership.status === "past_due"
          ? "Payment failed"
          : "Paid";
    return until
      ? `${state}, ${membership.endsThen ? "ends" : "renews"} ${until}`
      : state;
  }
  if (membership?.freeUntil && membership.freeUntil > new Date()) {
    return `Free until ${dates.date(membership.freeUntil)}`;
  }
  return "None";
}

const homeStates: Record<string, string> = {
  published: "Public",
  draft: "Draft",
  paused: "Paused",
};

export default async function MemberPage({
  params,
}: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const staff = await requireStaff(`/admin/members/${id}`);
  const member = UUID.test(id) ? await getMemberDetail(getDb(), id) : null;
  if (!member) notFound();
  const { swaps } = member;

  return (
    <main className={adminPage}>
      <Link
        href="/admin/members"
        className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All members
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className={adminTitle}>{member.name}</h1>
        <AccountState status={member.status} />
        {member.isStaff && <Pill tone="brand">Team</Pill>}
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Account">
          <dl className="divide-y">
            <Fact label="E-mail">
              <a
                href={`mailto:${member.email}`}
                className="break-all underline underline-offset-2"
              >
                {member.email}
              </a>
              {!member.emailVerified && ", not confirmed"}
            </Fact>
            <Fact label="Joined">{dates.date(member.joinedAt)}</Fact>
            <Fact label="Last seen">
              {member.lastSeenAt ? dates.ago(member.lastSeenAt) : "Signed out"}
            </Fact>
            <Fact label="Identity">
              {member.idVerified ? "Verified" : "Not verified"}
            </Fact>
            <Fact label="Membership">{membershipText(member)}</Fact>
            <Fact label="Swaps">
              {swaps.finished} finished, {swaps.agreed} agreed, {swaps.open}{" "}
              open, {swaps.cancelled} cancelled
            </Fact>
          </dl>
        </Panel>

        <Panel title="Homes">
          {member.homes.length === 0 ? (
            <p className="text-muted-foreground">No homes.</p>
          ) : (
            <ul className="divide-y">
              {member.homes.map((home) => (
                <li key={home.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {home.status === "published" &&
                    member.status === "active" ? (
                      <Link
                        href={`/homes/${home.id}`}
                        className="font-medium underline underline-offset-2"
                      >
                        {home.title}
                      </Link>
                    ) : (
                      <span className="font-medium">{home.title}</span>
                    )}
                    <Pill
                      tone={home.status === "published" ? "good" : "neutral"}
                    >
                      {home.hidden
                        ? "Hidden by us"
                        : (homeStates[home.status] ?? home.status)}
                    </Pill>
                    {home.verifiedAt && <Pill tone="brand">Verified</Pill>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {home.city}
                    {home.verifiedAt &&
                      `, verified ${dates.date(home.verifiedAt)}`}
                  </p>
                  {home.verifiedAt && <UnverifyButton listingId={home.id} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Points"
          description={`${number(member.points.available)} to spend, ${number(member.points.held)} set aside for stays`}
        >
          {member.ledger.length > 0 && (
            <ul className="mb-5 divide-y border-b text-sm">
              {member.ledger.map((entry) => (
                <li key={entry.id} className="flex gap-4 py-2">
                  <span className="min-w-0 flex-1 break-words">
                    {entry.description}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {dates.date(entry.createdAt)}
                  </span>
                  <span
                    className={cn(
                      "w-20 shrink-0 text-right font-semibold tabular-nums",
                      entry.amount > 0 && "text-success",
                    )}
                  >
                    {entry.amount > 0 ? "+" : "−"}
                    {number(Math.abs(entry.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <PointsForm memberId={member.id} />
        </Panel>

        <Panel
          title="Reports"
          description={`They sent ${member.reportsSent} ${member.reportsSent === 1 ? "report" : "reports"}.`}
        >
          {member.reports.length === 0 ? (
            <p>Nobody reported them.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {member.reports.map((report) => (
                <li key={report.id} className="flex justify-between gap-4">
                  <Link
                    href={`/admin/reports/${report.id}`}
                    className="underline underline-offset-2"
                  >
                    {reportCategoryLabels[report.category]}
                  </Link>
                  <span className="shrink-0 text-muted-foreground">
                    {dates.ago(report.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {member.id !== staff.id && (
            <CaseForm
              memberId={member.id}
              homes={member.homes.map(({ id: homeId, title }) => ({
                id: homeId,
                title,
              }))}
            />
          )}
        </Panel>
      </div>
    </main>
  );
}
