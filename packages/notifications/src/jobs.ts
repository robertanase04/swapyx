import {
  completeFinishedExchanges,
  expireBonuses,
  expireRequests,
  matchHomesToMemberships,
  processOutbox,
  publishDueReviews,
  repriceHomes,
  toDateString,
} from "@swapyx/core";
import {
  handleEvent,
  sendExpiryReminders,
  sendMembershipReminders,
  sendReviewReminders,
  sendTripReminders,
} from "./dispatch";
import { sendNewMatches } from "./matches";
import { sendPointsAlarm } from "./points-alarm";
import { pruneEmailDeliveries, type MailContext } from "./send";

/** What a run did, and the steps that broke and have to be looked at. */
export type JobsResult = {
  report: Record<string, number>;
  broken: string[];
};

/**
 * Runs the steps one after the other. One that throws is logged and noted,
 * and the rest still run: the scheduler doesn't retry, so otherwise one bad
 * row could hold up everything behind it for good.
 */
export async function runSteps(
  steps: Record<string, () => Promise<number>>,
): Promise<JobsResult> {
  const result: JobsResult = { report: {}, broken: [] };
  for (const [name, step] of Object.entries(steps)) {
    try {
      result.report[name] = await step();
    } catch (error) {
      console.error(`Scheduled job "${name}" failed`, error);
      result.broken.push(name);
    }
  }
  return result;
}

/**
 * Everything that runs on a clock, for one call to GET /api/v1/cron/tick.
 * Each step is safe to run again or at the same time on two servers, so a
 * schedule that fires twice or a slow run that overlaps the next does no
 * harm.
 */
export function scheduledJobs(
  ctx: MailContext,
  now: Date = new Date(),
  /** Whether a public home needs a membership (see the web app). */
  membershipRequired = false,
): Record<string, () => Promise<number>> {
  const today = toDateString(now);
  let outboxFailed = 0;
  return {
    expired: () => expireRequests(ctx.db, now),
    completed: () => completeFinishedExchanges(ctx.db, today),
    homesRepriced: () => repriceHomes(ctx.db),
    pointsExpired: () => expireBonuses(ctx.db, now),
    homesMatched: () =>
      matchHomesToMemberships(ctx.db, membershipRequired, now),
    reviewsPublished: () => publishDueReviews(ctx.db, now),
    // Deliver what the steps above (and the app since the last run) queued.
    outboxDelivered: async () => {
      let delivered = 0;
      for (let round = 0; round < 10; round++) {
        const result = await processOutbox(ctx.db, (event) =>
          handleEvent(ctx, event),
        );
        delivered += result.delivered;
        outboxFailed += result.failed;
        if (result.delivered + result.failed < 50) break;
      }
      return delivered;
    },
    outboxFailed: async () => outboxFailed,
    tripReminders: () => sendTripReminders(ctx, today),
    reviewReminders: () => sendReviewReminders(ctx, now),
    expiryReminders: () => sendExpiryReminders(ctx, now),
    membershipReminders: async () =>
      membershipRequired ? sendMembershipReminders(ctx, now) : 0,
    newMatches: () => sendNewMatches(ctx, now),
    pointsAlarm: () => sendPointsAlarm(ctx, now),
    // Once a day is enough; it's cheap to run every time.
    pruned: () => pruneEmailDeliveries(ctx.db),
  };
}
