import { runScheduledJobs } from "@swapyx/notifications";
import { apiError } from "@/lib/api-response";
import { settleRefunds } from "@/modules/billing/server";
import { deletePhotosThatAreDue } from "@/modules/identity/server";
import { getMailContext } from "@/modules/notifications/server";

// Has photos of identity documents deleted, returns money that is due,
// expires requests, completes stays, publishes reviews, sends the queued
// e-mails and the reminders. Call it every few minutes from a scheduler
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
  // First, so that a problem with e-mails can't keep photos from going or
  // money from being returned.
  const photosDeleted = await deletePhotosThatAreDue();
  const refunds = await settleRefunds();
  const report = {
    photosDeleted,
    refunds,
    ...(await runScheduledJobs(getMailContext())),
  };
  console.info(
    JSON.stringify({ event: "cron.tick", ms: Date.now() - started, ...report }),
  );
  return Response.json({ data: report });
}
