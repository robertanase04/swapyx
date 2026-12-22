import { runScheduledJobs } from "@swapyx/notifications";
import { apiError } from "@/lib/api-response";
import { settleRefunds } from "@/modules/billing/server";
import { getMailContext } from "@/modules/notifications/server";

// Expires requests, completes stays, publishes reviews, sends the queued
// e-mails and the reminders, and returns money that is due. Call it every few minutes from a scheduler
// (Vercel Cron, or any cron with the header below). Safe to call twice.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const devOpen = process.env.NODE_ENV !== "production" && !secret;
  if (
    !devOpen &&
    request.headers.get("authorization") !== `Bearer ${secret ?? ""}`
  ) {
    return apiError(401, "unauthorized", "Missing or wrong cron secret.");
  }
  const started = Date.now();
  const report = await runScheduledJobs(getMailContext());
  report.refunds = await settleRefunds();
  console.info(
    JSON.stringify({ event: "cron.tick", ms: Date.now() - started, ...report }),
  );
  return Response.json({ data: report });
}
