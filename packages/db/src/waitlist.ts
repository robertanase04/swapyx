import { gt } from "drizzle-orm";
import { getDb } from "./client";
import { waitlistSignups } from "./schema";

export function countWaitlistSignupsSince(since: Date): Promise<number> {
  return getDb().$count(waitlistSignups, gt(waitlistSignups.createdAt, since));
}
