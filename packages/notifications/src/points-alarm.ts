import {
  COVERAGE_LIMIT_MONTHS,
  pointsCoverage,
  SERVICE_FEE_PERCENT,
} from "@swapyx/core";
import { sendTemplate, type MailContext } from "./send";

/**
 * Tells whoever runs Swapyx that members hold more points than the homes can
 * honour, at most once a calendar month. Returns how many e-mails went out.
 */
export async function sendPointsAlarm(
  ctx: MailContext,
  now: Date,
): Promise<number> {
  const { points, homes, monthlyCapacity, months, tooHigh } =
    await pointsCoverage(ctx.db, now);
  if (!tooHigh) return 0;

  const result = await sendTemplate(ctx, {
    dedupeKey: `points-alarm:${now.toISOString().slice(0, 7)}`,
    to: { email: ctx.operatorEmail },
    template: "points_alarm",
    data: {
      points,
      homes,
      monthlyCapacity,
      months,
      limitMonths: COVERAGE_LIMIT_MONTHS,
      feePercent: SERVICE_FEE_PERCENT,
    },
  });
  if (result.status !== "sent") return 0;
  // Also in the log, for as long as no e-mail provider is set up.
  console.warn(
    JSON.stringify({
      event: "points.alarm",
      months,
      points,
      homes,
      monthlyCapacity,
    }),
  );
  return 1;
}
