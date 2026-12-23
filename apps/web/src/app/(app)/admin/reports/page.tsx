import { listReports, type ReportSummary } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { reportCategoryLabels } from "@swapyx/validation";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { Pill } from "@/components/account/ui";
import { datesIn } from "@/lib/dates";
import { requireStaff } from "@/modules/auth/server";
import { measureLabels } from "@/modules/reports";

// Only our team opens these pages: they stay in English.
const dates = datesIn("en");

export const metadata: Metadata = { title: "Reports · Swapyx" };

function State({ report }: { report: ReportSummary }) {
  if (!report.decidedAt) {
    return report.category === "safety_risk" ? (
      <Pill tone="warn">Urgent</Pill>
    ) : null;
  }
  if (!report.measure) return <Pill>No action</Pill>;
  return (
    <Pill tone={report.liftedAt ? "neutral" : "accent"}>
      {measureLabels[report.measure]}
      {report.liftedAt && ", taken back"}
    </Pill>
  );
}

export default async function ReportsPage({
  searchParams,
}: PageProps<"/admin/reports">) {
  const member = await requireStaff("/admin/reports");
  const open = (await searchParams).show !== "decided";
  const reports = await listReports(getDb(), { open });

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
        Reports
      </h1>
      <nav aria-label="Which reports" className="mt-6 flex gap-2">
        {[
          {
            href: "/admin/reports",
            label: `To decide (${member.openReports})`,
            on: open,
          },
          {
            href: "/admin/reports?show=decided",
            label: "Decided",
            on: !open,
          },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.on ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition",
              tab.on
                ? "bg-ink text-white"
                : "border bg-card hover:bg-secondary",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {reports.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed bg-card px-5 py-12 text-center text-muted-foreground">
          {open ? "Nothing waits for you." : "No decisions yet."}
        </p>
      ) : (
        <ul className="mt-6 divide-y overflow-hidden rounded-2xl bg-card shadow-card">
          {reports.map((report) => (
            <li key={report.id}>
              <Link
                href={`/admin/reports/${report.id}`}
                className="flex items-center gap-4 px-5 py-4 transition hover:bg-secondary/60"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold">
                      {report.reportedName ?? "Unknown member"}
                    </span>
                    <State report={report} />
                  </p>
                  <p className="mt-0.5 text-sm">
                    {reportCategoryLabels[report.category]}
                    {report.homeTitle && `, ${report.homeTitle}`}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {report.explanation}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-muted-foreground">
                  {dates.ago(report.decidedAt ?? report.createdAt)}
                </p>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
