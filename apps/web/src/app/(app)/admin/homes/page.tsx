import { waitingHomeChecks } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { adminPage, adminTitle, Nothing } from "@/components/admin/ui";
import { datesIn } from "@/lib/dates";
import { distanceText } from "@/modules/admin";
import { requireStaff } from "@/modules/auth/server";

const dates = datesIn("en");

export const metadata: Metadata = { title: "Homes to verify · Swapyx" };

export default async function HomeChecksPage() {
  await requireStaff("/admin/homes");
  const checks = await waitingHomeChecks(getDb());
  return (
    <main className={adminPage}>
      <h1 className={adminTitle}>Homes to verify</h1>
      {checks.length === 0 ? (
        <Nothing>Nothing waits for you.</Nothing>
      ) : (
        <ul className="mt-6 divide-y overflow-hidden rounded-2xl bg-card shadow-card">
          {checks.map((check) => (
            <li key={check.id}>
              <Link
                href={`/admin/homes/${check.id}`}
                className="flex items-center gap-4 px-5 py-4 transition hover:bg-secondary/60"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{check.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {check.ownerName}, {check.city}.{" "}
                    {distanceText(check.distanceM)}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-muted-foreground">
                  {dates.ago(check.submittedAt)}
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
