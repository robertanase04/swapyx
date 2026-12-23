import { toDateString } from "@swapyx/core";
import { sql } from "drizzle-orm";
import { sendToUser, type MailContext } from "./send";

/** A member hears about new homes at most this often. */
const EVERY_DAYS = 7;
/** Someone last written to longer ago than this misses the oldest homes. */
const LOOK_BACK_DAYS = 30;
const HOMES_MAX = 3;
/** Members written to in one run; the next run goes on with the rest. */
const MEMBERS_PER_RUN = 200;

type Match = {
  user_id: string;
  homes: {
    id: string;
    title: string;
    city: string;
    hostName: string;
    twoWay: boolean;
  }[];
};

/**
 * Tells members about homes published since their last such e-mail that
 * match them: in a city they would like to go to, or whose owner would like
 * to come to theirs. Both at once is the best match and comes first.
 *
 * Starts from the new homes, which are few, and not from the members.
 */
export async function sendNewMatches(
  ctx: MailContext,
  now: Date = new Date(),
): Promise<number> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const week = sql`make_interval(days => ${EVERY_DAYS}::int)`;
  const { rows } = await ctx.db.execute<Match>(sql`
    with fresh as (
      select l.id, l.owner_id, l.title, l.city, l.published_at,
             swapyx_unaccent(lower(l.city)) as city_key,
             p.display_name as host_name, p.wants_to_visit
      from listings l
      join users u on u.id = l.owner_id and u.status = 'active'
      join user_profiles p on p.user_id = l.owner_id
      where l.status = 'published'
        and l.published_at > ${at} - make_interval(days => ${LOOK_BACK_DAYS}::int)
        and l.published_at <= ${at}
    ), pairs as (
      -- A city of theirs that the member would like to go to…
      select f.id, me.user_id, true as i_want, false as they_want
      from fresh f
      join user_profiles me on f.city_key in (
        select swapyx_unaccent(lower(w)) from unnest(me.wants_to_visit) w)
      union all
      -- …or the member's own city, that the host would like to come to.
      select f.id, mine.owner_id, false, true
      from fresh f
      join listings mine on mine.status = 'published'
        and swapyx_unaccent(lower(mine.city)) in (
          select swapyx_unaccent(lower(w)) from unnest(f.wants_to_visit) w)
    ), matches as (
      select f.*, pair.user_id, bool_or(i_want) and bool_or(they_want) as two_way
      from pairs pair
      join fresh f on f.id = pair.id
      join users me on me.id = pair.user_id
      left join lateral (
        select max(d.created_at) as at from email_deliveries d
        where d.user_id = me.id and d.template = 'new_matches'
          and d.status <> 'failed'
      ) last on true
      where f.owner_id <> me.id
        and (last.at is null or last.at <= ${at} - ${week})
        and f.published_at > coalesce(last.at, ${at} - ${week})
        and me.status = 'active' and me.email_verified
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_id = me.id and b.blocked_id = f.owner_id)
             or (b.blocker_id = f.owner_id and b.blocked_id = me.id))
        and not exists (
          select 1 from notification_preferences n
          where n.user_id = me.id and n.category = 'matches'
            and n.channel = 'email' and not n.enabled)
        and not exists (
          select 1 from email_suppressions s where s.email = lower(me.email))
      group by f.id, f.owner_id, f.title, f.city, f.published_at, f.city_key,
               f.host_name, f.wants_to_visit, pair.user_id
    ), ranked as (
      select *, row_number() over (
        partition by user_id order by two_way desc, published_at desc, id) as place
      from matches
    )
    select user_id, json_agg(json_build_object(
             'id', id, 'title', title, 'city', city,
             'hostName', host_name, 'twoWay', two_way) order by place) as homes
    from ranked
    where place <= ${HOMES_MAX}
    group by user_id
    order by user_id
    limit ${MEMBERS_PER_RUN}
  `);
  let sent = 0;
  for (const row of rows) {
    const result = await sendToUser(ctx, row.user_id, {
      dedupeKey: `new-matches:${row.user_id}:${toDateString(now)}`,
      template: "new_matches",
      data: (user) => ({ recipientName: user.name, homes: row.homes }),
    });
    if (result.status === "sent") sent++;
  }
  return sent;
}
