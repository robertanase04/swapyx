import "server-only";

import {
  coverPhotoSql,
  listReviewsAbout,
  ratingSummary,
  redactContactInfo,
  type RatingSummary,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { sql } from "drizzle-orm";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { datesIn } from "@/lib/dates";
import { getKnown } from "@/lib/known-server";
import type { Review } from "@/modules/listings";
import { databaseConfigured } from "@/modules/search/server";
import { initialsOf, toneFor } from "@/modules/search";

export type PublicMember = {
  id: string;
  name: string;
  initials: string;
  tone: string;
  photo: string | null;
  verified: boolean;
  work: string | null;
  bio: string | null;
  languages: string[];
  wantsToVisit: string[];
  joinedAt: string;
  swaps: number;
  homes: { id: string; title: string; city: string; photo: string | null }[];
  rating: Pick<RatingSummary, "count" | "average">;
  reviews: (Review & { id: string; authorId: string })[];
  inSearchEngines: boolean;
};

/** Texts from before the profile refused contact details may hold some. */
const withoutContacts = (text: string | null) =>
  text && redactContactInfo(text).text;

/**
 * What anyone may know about a member. Null for an account that is closing,
 * suspended or gone, and between members where one blocked the other.
 * Nothing private belongs here: the page opens without signing in.
 */
export const getPublicMember = cache(
  async (id: string, viewerId: string | null): Promise<PublicMember | null> => {
    if (!databaseConfigured() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const db = getDb();
    const { rows } = await db.execute<{
      display_name: string;
      avatar_url: string | null;
      work: string | null;
      bio: string | null;
      languages: string[];
      wants_to_visit: string[];
      created_at: string;
      verified: boolean;
      swaps: number;
      in_search_engines: boolean | null;
      homes: PublicMember["homes"];
    }>(sql`
      select p.display_name, p.avatar_url, p.work, p.bio, p.languages,
             p.wants_to_visit, u.created_at,
             pref.profile_in_search_engines as in_search_engines,
             exists (select 1 from identity_verifications v where v.user_id = u.id
                     and v.kind = 'identity' and v.status = 'verified') as verified,
             (select count(*)::int from exchanges e where e.status = 'completed'
                and u.id in (e.host_id, e.requester_id)) as swaps,
             (select coalesce(json_agg(json_build_object(
                       'id', l.id, 'title', l.title, 'city', l.city,
                       'photo', ${coverPhotoSql("l")})
                       order by l.published_at, l.id), '[]'::json)
                from listings l
               where l.owner_id = u.id and l.status = 'published') as homes
      from users u
      join user_profiles p on p.user_id = u.id
      left join user_preferences pref on pref.user_id = u.id
      where u.id = ${id}::uuid and u.status = 'active'
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_id = ${viewerId}::uuid and b.blocked_id = u.id)
             or (b.blocker_id = u.id and b.blocked_id = ${viewerId}::uuid))
    `);
    const row = rows[0];
    if (!row) return null;
    const [{ reviews }, rating, known, locale] = await Promise.all([
      listReviewsAbout(db, { userId: id, limit: 10 }),
      ratingSummary(db, { userId: id }),
      getKnown(),
      getLocale(),
    ]);
    const dates = datesIn(locale);
    return {
      id,
      name: row.display_name,
      initials: initialsOf(row.display_name),
      tone: toneFor(id),
      photo: row.avatar_url,
      verified: row.verified,
      work: withoutContacts(row.work),
      bio: withoutContacts(row.bio),
      languages: row.languages,
      wantsToVisit: row.wants_to_visit,
      joinedAt: row.created_at,
      swaps: row.swaps,
      homes: row.homes,
      rating,
      reviews: reviews.map((review) => {
        // "Swapyx member" once the author has closed their account.
        const author = known(review.authorName);
        return {
          id: review.id,
          authorId: review.authorId,
          author,
          initials: initialsOf(author),
          tone: toneFor(review.authorId),
          photo: review.authorAvatarUrl,
          when: dates.month(review.publishedAt),
          body: review.body,
        };
      }),
      inSearchEngines: row.in_search_engines ?? true,
    };
  },
);
