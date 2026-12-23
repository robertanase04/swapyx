import { getReport, type ReportDetail } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { reportCategoryLabels } from "@swapyx/validation";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import { actionClass, Panel, Pill } from "@/components/account/ui";
import { ActionButton } from "@/components/app/action-button";
import { datesIn } from "@/lib/dates";
import { requireStaff } from "@/modules/auth/server";
import { measureLabels, takeBack, usualGround } from "@/modules/reports";
import { DecisionForm } from "./decision-form";

// Only our team opens these pages: they stay in English.
const dates = datesIn("en");

export const metadata: Metadata = { title: "Report · Swapyx" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function Decided({ detail }: { detail: ReportDetail }) {
  const { report } = detail;
  const inForce =
    !report.liftedAt &&
    (report.measure === "home_hidden" ||
      report.measure === "account_suspended");
  return (
    <Panel
      title={report.measure ? measureLabels[report.measure] : "No action"}
      description={`Decided ${dates.ago(report.decidedAt!)}${report.liftedAt ? `, taken back ${dates.ago(report.liftedAt)}` : ""}`}
    >
      <p className="break-words whitespace-pre-line">{report.decision}</p>
      {report.ground && (
        <p className="mt-2 text-sm text-muted-foreground">
          Rule or law: {report.ground}
        </p>
      )}
      {inForce && (
        <div className="mt-5 border-t pt-4">
          <p className="mb-3 text-sm text-muted-foreground">
            {report.measure === "account_suspended"
              ? "Taking it back lets them sign in and shows their homes again. Swaps that were cancelled don't come back."
              : "Taking it back lets the owner make the home public again."}{" "}
            If another report led to the same measure, it stays until that one
            is taken back too.
          </p>
          <ActionButton
            action={takeBack.bind(null, report.id)}
            className={actionClass()}
          >
            Take it back
          </ActionButton>
        </div>
      )}
    </Panel>
  );
}

export default async function ReportPage({
  params,
}: PageProps<"/admin/reports/[id]">) {
  const { id } = await params;
  await requireStaff(`/admin/reports/${id}`);
  const detail = UUID.test(id) ? await getReport(getDb(), id) : null;
  if (!detail) notFound();
  const { report, reporter, member, home, messages, others } = detail;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 pt-8 pb-16 sm:px-8">
      <Link
        href="/admin/reports"
        className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All reports
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
        {member ? `Report about ${member.name}` : "Report"}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {reportCategoryLabels[report.category]}, sent{" "}
        {dates.ago(report.createdAt)}
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Panel title="What they told us">
            <p className="break-words whitespace-pre-line">
              {report.explanation}
            </p>
            <p className="mt-4 text-sm break-words text-muted-foreground">
              From {report.reporterName} ({report.reporterEmail})
              {report.reporterId ? "" : ", not signed in"}.{" "}
              {reporter.sent === 1
                ? "Their first report."
                : `${reporter.sent} reports so far, ${reporter.unfounded} without a breach.`}
            </p>
            <p className="mt-1 text-sm break-all text-muted-foreground">
              Link: {report.targetUrl}
            </p>
          </Panel>

          {home && (
            <Panel
              title={home.title || `A home in ${home.city}`}
              action={
                <Pill tone={home.status === "published" ? "good" : "neutral"}>
                  {home.hidden
                    ? "Hidden by us"
                    : home.status === "published"
                      ? "Public"
                      : "Not public"}
                </Pill>
              }
            >
              <p className="text-sm text-muted-foreground">{home.city}</p>
              <p className="mt-2 break-words whitespace-pre-line">
                {home.description || "No description."}
              </p>
              {home.photos.length > 0 && (
                <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {home.photos.map((url, index) => (
                    <li key={url}>
                      {/* Already resized for cards. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Photo ${index + 1}`}
                        loading="lazy"
                        className="aspect-[4/3] w-full rounded-lg object-cover"
                      />
                    </li>
                  ))}
                </ul>
              )}
              {home.status === "published" && member?.status === "active" && (
                <Link
                  href={`/homes/${home.id}`}
                  className={actionClass("outline", "mt-4")}
                >
                  Open its page
                </Link>
              )}
            </Panel>
          )}

          {report.conversationId && (
            <Panel
              title="Their conversation"
              description="Open to you because one of them reported it. Contact details sent before a swap is confirmed stay hidden."
            >
              {messages.length === 0 ? (
                <p className="text-muted-foreground">No messages.</p>
              ) : (
                <ol className="max-h-[32rem] space-y-3 overflow-y-auto">
                  {messages.map((message) => (
                    <li
                      key={message.id}
                      className={cn(
                        "rounded-xl px-4 py-3",
                        message.senderId === null
                          ? "text-center text-sm text-muted-foreground"
                          : message.senderId === report.reportedId
                            ? "bg-accent-soft"
                            : "bg-secondary/60",
                      )}
                    >
                      {message.senderId !== null && (
                        <p className="mb-1 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            {message.senderId === report.reportedId
                              ? (member?.name ?? "Reported member")
                              : report.reporterName}
                          </span>{" "}
                          {dates.ago(message.createdAt)}
                        </p>
                      )}
                      <p className="break-words whitespace-pre-line">
                        {message.body}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          )}
        </div>

        <div className="space-y-6 lg:sticky lg:top-24">
          {member && (
            <Panel
              title={member.name}
              action={
                <Pill tone={member.status === "active" ? "good" : "warn"}>
                  {member.status === "active"
                    ? "Active"
                    : member.status === "suspended"
                      ? "Suspended"
                      : member.status === "erased"
                        ? "Erased"
                        : "Closing"}
                </Pill>
              }
            >
              <p className="text-sm break-all">{member.email}</p>
              {member.status !== "erased" && (
                <Link
                  href={`/admin/members/${member.id}`}
                  className="text-sm font-medium underline underline-offset-2"
                >
                  Everything about them
                </Link>
              )}
              <p className="mt-1 text-sm text-muted-foreground">
                Joined {dates.date(member.joinedAt)},{" "}
                {member.verified ? "ID verified" : "ID not verified"}. Public
                homes: {member.publicHomes}.
              </p>
              <div className="mt-4 border-t pt-4 text-sm">
                {others.length === 0 ? (
                  <p>No other reports about them.</p>
                ) : (
                  <>
                    <p className="font-semibold">
                      Other reports about them ({others.length})
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {others.map((other) => (
                        <li key={other.id}>
                          <Link
                            href={`/admin/reports/${other.id}`}
                            className="underline-offset-2 hover:underline"
                          >
                            {reportCategoryLabels[other.category]}
                          </Link>
                          <span className="block text-muted-foreground">
                            {dates.ago(other.createdAt)},{" "}
                            {other.measure
                              ? measureLabels[other.measure].toLowerCase()
                              : other.status === "no_action"
                                ? "no action"
                                : "to decide"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </Panel>
          )}
          {report.decidedAt ? (
            <Decided detail={detail} />
          ) : (
            <DecisionForm
              reportId={report.id}
              ground={usualGround[report.category]}
              hasHome={home !== null}
              member={
                member && {
                  name: member.name,
                  openRequests: member.openRequests,
                  comingStays: member.comingStays,
                }
              }
            />
          )}
        </div>
      </div>
    </main>
  );
}
