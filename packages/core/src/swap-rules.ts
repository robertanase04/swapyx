import { identityVerifications, listings, userPreferences } from "@swapyx/db";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { DomainError } from "./errors";
import type { Tx } from "./tx";

/**
 * What a member accepts, from Account › Preferences, over all their homes:
 * the shortest stay, and whether only members with a checked ID may ask.
 * The rules are for what others ask of them, not for what they offer.
 */

/**
 * The shortest stay a home takes from a guest, in SQL. The first choice,
 * one week, leaves it to each home, which may take less. A home whose
 * longest stay is under the member's shortest takes exactly that, or nobody
 * could ever ask for it.
 */
export function shortestStaySql(alias: string): SQL<number> {
  const home = sql.raw(alias);
  return sql<number>`greatest(${home}.min_nights, least(${home}.max_nights, coalesce((
    select rules.min_stay_weeks * 7 from user_preferences rules
    where rules.user_id = ${home}.owner_id and rules.min_stay_weeks > 1
  ), 1)))`;
}

export async function shortestStay(
  tx: Tx,
  home: { id: string; minNights: number },
): Promise<number> {
  const [row] = await tx
    .select({ nights: shortestStaySql("listings").mapWith(Number) })
    .from(listings)
    .where(eq(listings.id, home.id));
  return row?.nights ?? home.minNights;
}

/** Turns away a guest whose ID wasn't checked, if the host asks for that. */
export async function requireVerifiedGuest(
  tx: Tx,
  { hostId, guestId }: { hostId: string; guestId: string },
): Promise<void> {
  const [rules] = await tx
    .select({ verifiedOnly: userPreferences.verifiedOnlyRequests })
    .from(userPreferences)
    .where(eq(userPreferences.userId, hostId));
  if (!rules?.verifiedOnly) return;
  const [verified] = await tx
    .select({ id: identityVerifications.id })
    .from(identityVerifications)
    .where(
      and(
        eq(identityVerifications.userId, guestId),
        eq(identityVerifications.kind, "identity"),
        eq(identityVerifications.status, "verified"),
      ),
    )
    .limit(1);
  if (!verified) {
    throw new DomainError(
      "FORBIDDEN",
      "This member only takes requests from members with a verified ID. Verify yours under Account, Verification.",
    );
  }
}
