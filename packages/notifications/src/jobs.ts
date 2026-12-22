import {
  completeFinishedExchanges,
  expireBonuses,
  expireRequests,
  processOutbox,
  publishDueReviews,
  toDateString,
} from "@swapyx/core";
import {
  handleEvent,
  sendExpiryReminders,
  sendReviewReminders,
  sendTripReminders,
} from "./dispatch";
import { pruneEmailDeliveries, type MailContext } from "./send";

/**
 * Everything that runs on a clock, in one call, so one cron entry
 * (GET /api/v1/cron/tick, every few minutes) is enough. Each step is safe
 * to run again or at the same time on two servers, so a cron that fires
 * twice or a slow run that overlaps the next does no harm.
 */
export async function runScheduledJobs(
  ctx: MailContext,
  now: Date = new Date(),
): Promise<Record<string, number>> {
  const today = toDateString(now);
  const report: Record<string, number> = {};

  report.expired = await expireRequests(ctx.db, now);
  report.completed = await completeFinishedExchanges(ctx.db, today);
  report.pointsExpired = await expireBonuses(ctx.db, now);
  report.reviewsPublished = await publishDueReviews(ctx.db, now);

  // Deliver what the steps above (and the app since the last run) queued.
  let delivered = 0;
  let failed = 0;
  for (let round = 0; round < 10; round++) {
    const result = await processOutbox(ctx.db, (event) =>
      handleEvent(ctx, event),
    );
    delivered += result.delivered;
    failed += result.failed;
    if (result.delivered + result.failed < 50) break;
  }
  report.outboxDelivered = delivered;
  report.outboxFailed = failed;

  report.tripReminders = await sendTripReminders(ctx, today);
  report.reviewReminders = await sendReviewReminders(ctx, now);
  report.expiryReminders = await sendExpiryReminders(ctx, now);
  // Once a day is enough; it's cheap to run every time.
  report.pruned = await pruneEmailDeliveries(ctx.db);
  return report;
}
