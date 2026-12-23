import { endSwapsOfClosingAccounts } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { runSteps, scheduledJobs } from "@swapyx/notifications";
import { apiError } from "@/lib/api-response";
import {
  membershipIsRequired,
  settleClosedSubscriptions,
  settleRefunds,
  settleWithdrawn,
} from "@/modules/billing/server";
import { eraseAccountsThatAreDue } from "@/modules/erasing/server";
import { deletePhotosThatAreDue } from "@/modules/identity/server";
import { getMailContext } from "@/modules/notifications/server";

// Has photos of identity documents deleted, ends the swaps and subscriptions
// of accounts that are closing, ends contracts members withdrew from, returns
// money that is due, expires requests,
// completes stays, hides homes whose owner's membership ended, publishes
// reviews, sends the queued e-mails and the reminders, and erases the data of
// closed accounts. The schedule is in apps/web/vercel.json; any other
// scheduler works too, with the header below. Safe to call twice.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function mayRun(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!mayRun(request)) {
    return apiError(401, "unauthorized", "Missing or wrong cron secret.");
  }
  const started = Date.now();
  const { report, broken } = await runSteps({
    photosDeleted: deletePhotosThatAreDue,
    closingSwaps: () => endSwapsOfClosingAccounts(getDb()),
    closingSubscriptions: () => settleClosedSubscriptions(),
    withdrawals: settleWithdrawn,
    refunds: settleRefunds,
    ...scheduledJobs(getMailContext(), new Date(), membershipIsRequired()),
    // After closingSubscriptions: it needs the record of the subscription.
    accountsErased: eraseAccountsThatAreDue,
  });
  console.info(
    JSON.stringify({
      event: "cron.tick",
      ms: Date.now() - started,
      ...report,
      broken,
    }),
  );
  // Marks the run as failed in Vercel's history of the schedule.
  return Response.json(
    { data: { ...report, broken } },
    { status: broken.length > 0 ? 500 : 200 },
  );
}
