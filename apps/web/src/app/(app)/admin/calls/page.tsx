import { getDb } from "@swapyx/db";
import { waitingCalls } from "@swapyx/identity";
import type { Metadata } from "next";
import Link from "next/link";
import { actionClass } from "@/components/account/ui";
import { AnswerForm } from "@/components/admin/answer-form";
import { adminPage, adminTitle, Nothing } from "@/components/admin/ui";
import { datesIn } from "@/lib/dates";
import { answerCall } from "@/modules/admin";
import { requireStaff } from "@/modules/auth/server";

const dates = datesIn("en");

export const metadata: Metadata = { title: "ID calls · Swapyx" };

export default async function CallsPage() {
  await requireStaff("/admin/calls");
  const calls = await waitingCalls(getDb());
  return (
    <main className={adminPage}>
      <h1 className={adminTitle}>ID video calls</h1>
      <p className="mt-2 max-w-[65ch] text-muted-foreground">
        For members who don&apos;t want a selfie check. Agree on a time by
        e-mail, then compare the person with the photo on their ID, and check
        that it hasn&apos;t expired and that they are an adult. Don&apos;t
        record the call, take pictures or write down the document number.
      </p>
      {calls.length === 0 ? (
        <Nothing>Nobody waits for a call.</Nothing>
      ) : (
        <ul className="mt-6 space-y-4">
          {calls.map((call) => (
            <li
              key={call.id}
              className="flex flex-wrap items-start justify-between gap-5 rounded-2xl bg-card p-5 shadow-card"
            >
              <div>
                <Link
                  href={`/admin/members/${call.userId}`}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  {call.name}
                </Link>
                <p className="text-sm break-all">{call.email}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Asked {dates.ago(call.askedAt)}
                </p>
                <a
                  href={`mailto:${call.email}?subject=${encodeURIComponent("Your Swapyx video call")}`}
                  className={actionClass("outline", "mt-3")}
                >
                  Write to them
                </a>
              </div>
              <div className="w-full sm:w-80">
                <p className="mb-2 text-sm font-medium">After the call</p>
                <AnswerForm
                  id={call.id}
                  answer={answerCall}
                  yes="Identity is right"
                  no="Not verified"
                  hint="Such as: The passport has expired."
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
