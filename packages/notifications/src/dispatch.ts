import {
  BONUS_POINTS,
  REVIEW_WINDOW_DAYS,
  bonusesLeft,
  endingMemberships,
  type OutboxEvent,
  type OutboxTopic,
} from "@swapyx/core";
import {
  reportCategoryLabels,
  type ReportCategory,
  type ReportMeasure,
} from "@swapyx/validation";
import { sql } from "drizzle-orm";
import type { Recipient } from "./preferences";
import { sendTemplate, sendToUser, type MailContext } from "./send";
import type { SwapData, WithdrawalData } from "./templates";

/**
 * Turns outbox events into e-mails. processOutbox() calls handleEvent for
 * each event, at least once: every e-mail has a dedupe key made of the
 * event id, the template and the member, so running an event twice sends
 * nothing new. Events no e-mail is about are accepted and ignored.
 */

const DAY_MS = 86_400_000;
/** At most one "new message" e-mail per conversation and member per window. */
export const MESSAGE_EMAIL_WINDOW_MS = 15 * 60_000;

type ExchangeRow = {
  id: string;
  kind: "reciprocal" | "points";
  status: string;
  requester_id: string;
  host_id: string;
  points_total: number;
  points_from_host: boolean;
  points_fee: number;
  offer_number: number;
  /** Bought for this stay and returned as money: points and cents. */
  refunded_points: number;
  refunded_amount: number;
  /** Who put the dates on the table; the other member is to answer. */
  proposer_id: string;
  close_reason: string | null;
  expires_at: Date;
  created_at: Date;
  completed_at: Date | null;
  host_title: string;
  host_city: string;
  requester_city: string | null;
  guest_check_in: string | null;
  guest_check_out: string | null;
  host_check_in: string | null;
  host_check_out: string | null;
  requester_name: string;
  host_name: string;
};

async function loadExchange(ctx: MailContext, exchangeId: string) {
  const { rows } = await ctx.db.execute<ExchangeRow>(sql`
    select e.id, e.kind, e.status, e.requester_id, e.host_id, e.points_total, e.points_fee, e.points_from_host,
           e.offer_number, coalesce(o.proposer_id, e.requester_id) as proposer_id,
           r.points::int as refunded_points, r.amount::int as refunded_amount,
           e.close_reason, e.expires_at, e.created_at, e.completed_at,
           hl.title as host_title, hl.city as host_city, rl.city as requester_city,
           g.check_in::text as guest_check_in, g.check_out::text as guest_check_out,
           h.check_in::text as host_check_in, h.check_out::text as host_check_out,
           coalesce(rp.display_name, 'A member') as requester_name,
           coalesce(hp.display_name, 'A member') as host_name
    from exchanges e
    join listings hl on hl.id = e.host_listing_id
    left join listings rl on rl.id = e.requester_listing_id
    left join exchange_offers o
      on o.exchange_id = e.id and o.number = e.offer_number
    left join lateral (
      select check_in, check_out from calendar_entries
      where exchange_id = e.id and listing_id = e.host_listing_id
      order by created_at limit 1
    ) g on true
    left join lateral (
      select check_in, check_out from calendar_entries
      where exchange_id = e.id and listing_id = e.requester_listing_id
      order by created_at limit 1
    ) h on true
    cross join lateral (
      select coalesce(sum(points), 0) as points, coalesce(sum(amount), 0) as amount
      from billing_checkouts
      where exchange_id = e.id and refund_due_at is not null
    ) r
    left join user_profiles rp on rp.user_id = e.requester_id
    left join user_profiles hp on hp.user_id = e.host_id
    where e.id = ${exchangeId}::uuid
  `);
  return rows[0];
}

/** The guest pays, or in a swap whoever gets the better stay. */
const paysPoints = (e: ExchangeRow, userId: string) =>
  e.points_total > 0 &&
  userId === (e.points_from_host ? e.host_id : e.requester_id);

function swapData(e: ExchangeRow, recipient: Recipient): SwapData {
  const recipientIsHost = recipient.userId === e.host_id;
  return {
    exchangeId: e.id,
    recipientName: recipient.name,
    otherName: recipientIsHost ? e.requester_name : e.host_name,
    kind: e.kind,
    homeTitle: e.host_title,
    homeCity: e.host_city,
    checkIn: e.guest_check_in ?? "",
    checkOut: e.guest_check_out ?? "",
    otherHomeCity: e.requester_city,
    otherCheckIn: e.host_check_in,
    otherCheckOut: e.host_check_out,
    pointsTotal: paysPoints(e, recipient.userId)
      ? e.points_total
      : e.points_total - e.points_fee,
    youPay: paysPoints(e, recipient.userId),
  };
}

export async function handleEvent(
  ctx: MailContext,
  event: OutboxEvent,
): Promise<void> {
  const topic = event.topic as OutboxTopic;
  const payload = event.payload as Record<
    string,
    string | number | boolean | null
  >;
  const key = (template: string, userId: string) =>
    `outbox:${event.id}:${template}:${userId}`;

  if (topic.startsWith("exchange.")) {
    const exchange = await loadExchange(ctx, String(payload.exchangeId));
    if (!exchange) return;
    const { requester_id: requester, host_id: host } = exchange;
    const actor = payload.actorId ? String(payload.actorId) : null;

    switch (topic) {
      case "exchange.requested": {
        // Only worth sending while the request is still open.
        if (exchange.status !== "requested") return;
        const { rows } = await ctx.db.execute<{ body: string }>(sql`
          select m.body from messages m
          join conversations c on c.id = m.conversation_id
          where c.exchange_id = ${exchange.id}::uuid and m.kind = 'text'
            and m.sender_id = ${requester}::uuid
          order by m.seq limit 1
        `);
        const hours = Math.max(
          1,
          Math.round(
            (new Date(exchange.expires_at).getTime() -
              new Date(exchange.created_at).getTime()) /
              3_600_000,
          ),
        );
        await sendToUser(ctx, host, {
          dedupeKey: key("exchange_requested", host),
          template: "exchange_requested",
          data: (user) => ({
            ...swapData(exchange, user),
            note: rows[0]?.body ?? "",
            hoursToAnswer: hours,
          }),
        });
        return;
      }
      case "exchange.dates_proposed": {
        // Skip it if other dates or an answer came before this ran.
        if (
          exchange.status !== "requested" ||
          Number(payload.offerNumber) !== exchange.offer_number
        ) {
          return;
        }
        const { rows } = await ctx.db.execute<{ body: string }>(sql`
          select body from messages
          where sender_id = ${actor}::uuid
            and client_id = ${`offer:${exchange.id}:${exchange.offer_number}`}
        `);
        const other = actor === requester ? host : requester;
        await sendToUser(ctx, other, {
          dedupeKey: key("exchange_dates_proposed", other),
          template: "exchange_dates_proposed",
          data: (user) => ({
            ...swapData(exchange, user),
            note: rows[0]?.body ?? null,
          }),
        });
        return;
      }
      case "exchange.awaiting_payment": {
        // Skip it if the dates changed or the guest was quicker.
        if (
          exchange.status !== "requested" ||
          Number(payload.offerNumber) !== exchange.offer_number
        ) {
          return;
        }
        const hours = Math.max(
          1,
          Math.round(
            (new Date(exchange.expires_at).getTime() - Date.now()) / 3_600_000,
          ),
        );
        await sendToUser(ctx, requester, {
          dedupeKey: key("exchange_awaiting_payment", requester),
          template: "exchange_awaiting_payment",
          data: (user) => ({
            ...swapData(exchange, user),
            hoursToPay: hours,
            needsMembership: Boolean(payload.needsMembership),
          }),
        });
        return;
      }
      case "exchange.payment_returned": {
        const { rows } = await ctx.db.execute<{
          amount: number;
          user_id: string | null;
        }>(sql`
          select amount, user_id from billing_checkouts
          where id = ${String(payload.checkoutId)}::uuid
        `);
        const buyer = rows[0]?.user_id;
        if (!buyer) return;
        await sendToUser(ctx, buyer, {
          dedupeKey: key("exchange_payment_returned", buyer),
          template: "exchange_payment_returned",
          data: (user) => ({
            ...swapData(exchange, user),
            amount: rows[0]!.amount,
          }),
        });
        return;
      }
      case "exchange.confirmed": {
        // News for the member who didn't take the last step.
        const other = actor === requester ? host : requester;
        await sendToUser(ctx, other, {
          dedupeKey: key("exchange_confirmed", other),
          template: "exchange_confirmed",
          data: (user) => ({
            ...swapData(exchange, user),
            youWereHost: other === host,
            // The guest's own dates, which they could confirm only after
            // the host's yes: they have bought the missing points.
            guestPaid: other === host && exchange.proposer_id === requester,
          }),
        });
        return;
      }
      case "exchange.declined":
        await sendToUser(ctx, requester, {
          dedupeKey: key("exchange_declined", requester),
          template: "exchange_declined",
          data: (user) => swapData(exchange, user),
        });
        return;
      case "exchange.withdrawn":
        await sendToUser(ctx, host, {
          dedupeKey: key("exchange_withdrawn", host),
          template: "exchange_withdrawn",
          data: (user) => swapData(exchange, user),
        });
        return;
      case "exchange.expired": {
        if (payload.reason === "not_paid") {
          for (const userId of [requester, host]) {
            await sendToUser(ctx, userId, {
              dedupeKey: key("exchange_not_paid", userId),
              template: "exchange_not_paid",
              data: (user) => ({
                ...swapData(exchange, user),
                youWereHost: userId === host,
              }),
            });
          }
          return;
        }
        const reason =
          payload.reason === "dates_taken" ? "dates_taken" : "no_answer";
        // The one who asked last hears that no answer came, the other that
        // they missed it.
        const asker = exchange.proposer_id;
        const silent = asker === requester ? host : requester;
        await sendToUser(ctx, asker, {
          dedupeKey: key("exchange_expired", asker),
          template: "exchange_expired",
          data: (user) => ({
            ...swapData(exchange, user),
            reason,
            missedByYou: false,
            youWereHost: asker === host,
          }),
        });
        if (reason === "no_answer") {
          await sendToUser(ctx, silent, {
            dedupeKey: key("exchange_expired", silent),
            template: "exchange_expired",
            data: (user) => ({
              ...swapData(exchange, user),
              reason,
              missedByYou: true,
              youWereHost: silent === host,
            }),
          });
        }
        return;
      }
      case "exchange.cancelled": {
        for (const userId of [requester, host]) {
          if (userId === actor) continue;
          const payer = paysPoints(exchange, userId);
          await sendToUser(ctx, userId, {
            dedupeKey: key("exchange_cancelled", userId),
            template: "exchange_cancelled",
            data: (user) => ({
              ...swapData(exchange, user),
              reason:
                (payload.reason as string | null) ?? exchange.close_reason,
              pointsReturned: payer
                ? Math.max(0, exchange.points_total - exchange.refunded_points)
                : 0,
              moneyReturned: payer ? exchange.refunded_amount : 0,
            }),
          });
        }
        return;
      }
      case "exchange.completed":
        for (const userId of [requester, host]) {
          await sendToUser(ctx, userId, {
            dedupeKey: key("exchange_completed", userId),
            template: "exchange_completed",
            data: (user) => ({
              ...swapData(exchange, user),
              reviewDays: REVIEW_WINDOW_DAYS,
            }),
          });
        }
        return;
      default:
        return;
    }
  }

  switch (topic) {
    case "message.created":
      await messageCreated(ctx, String(payload.messageId));
      return;

    case "points.captured": {
      const hostId = String(payload.hostId);
      const { rows } = await ctx.db.execute<{
        available: number;
        guest: string;
      }>(sql`
        select coalesce(a.available, 0)::int as available,
               coalesce((select display_name from user_profiles where user_id = ${String(payload.guestId)}::uuid), 'Your guest') as guest
        from (select 1) one
        left join points_accounts a on a.user_id = ${hostId}::uuid
      `);
      await sendToUser(ctx, hostId, {
        dedupeKey: key("points_earned", hostId),
        template: "points_earned",
        data: (user) => ({
          recipientName: user.name,
          guestName: rows[0]?.guest ?? "Your guest",
          amount: Number(payload.amount),
          balance: rows[0]?.available ?? 0,
        }),
      });
      return;
    }

    case "review.submitted": {
      const { rows } = await ctx.db.execute<{
        published_at: Date | null;
        completed_at: Date | null;
        author: string;
      }>(sql`
        select r.published_at, e.completed_at,
               coalesce(p.display_name, 'Your swap partner') as author
        from reviews r
        join exchanges e on e.id = r.exchange_id
        left join user_profiles p on p.user_id = r.author_id
        where r.id = ${String(payload.reviewId)}::uuid
      `);
      const review = rows[0];
      // If it was published at once, the other side wrote first and gets
      // the "reviews are live" e-mail instead.
      if (!review || review.published_at || !review.completed_at) return;
      const closes =
        new Date(review.completed_at).getTime() + REVIEW_WINDOW_DAYS * DAY_MS;
      const daysLeft = Math.max(1, Math.ceil((closes - Date.now()) / DAY_MS));
      const subjectId = String(payload.subjectId);
      await sendToUser(ctx, subjectId, {
        dedupeKey: key("review_received", subjectId),
        template: "review_received",
        data: (user) => ({
          recipientName: user.name,
          authorName: review.author,
          exchangeId: String(payload.exchangeId),
          daysLeft,
        }),
      });
      return;
    }

    case "review.published": {
      const exchangeId = String(payload.exchangeId);
      const { rows } = await ctx.db.execute<{
        author_id: string;
        subject_id: string;
        rating: number;
        body: string;
        author_name: string;
        subject_name: string;
      }>(sql`
        select r.author_id, r.subject_id, r.rating, r.body,
               coalesce(a.display_name, 'Your swap partner') as author_name,
               coalesce(s.display_name, 'Your swap partner') as subject_name
        from reviews r
        left join user_profiles a on a.user_id = r.author_id
        left join user_profiles s on s.user_id = r.subject_id
        where r.exchange_id = ${exchangeId}::uuid and r.published_at is not null
      `);
      const members = [String(payload.requesterId), String(payload.hostId)];
      for (const userId of members) {
        const aboutMe = rows.find((r) => r.subject_id === userId);
        const mine = rows.find((r) => r.author_id === userId);
        if (!aboutMe && !mine) continue;
        const otherName =
          aboutMe?.author_name ?? mine?.subject_name ?? "Your swap partner";
        await sendToUser(ctx, userId, {
          dedupeKey: key("reviews_published", userId),
          template: "reviews_published",
          data: (user) => ({
            recipientName: user.name,
            otherName,
            exchangeId,
            rating: aboutMe?.rating ?? null,
            body: aboutMe?.body ?? null,
          }),
        });
      }
      return;
    }

    case "review.responded": {
      const authorId = String(payload.authorId);
      const { rows } = await ctx.db.execute<{
        response: string | null;
        subject: string;
      }>(sql`
        select r.response, coalesce(p.display_name, 'The member you reviewed') as subject
        from reviews r left join user_profiles p on p.user_id = r.subject_id
        where r.id = ${String(payload.reviewId)}::uuid
      `);
      if (!rows[0]?.response) return;
      await sendToUser(ctx, authorId, {
        dedupeKey: key("review_response", authorId),
        template: "review_response",
        data: (user) => ({
          recipientName: user.name,
          subjectName: rows[0]!.subject,
          response: rows[0]!.response!,
        }),
      });
      return;
    }

    case "identity.decided": {
      const { rows } = await ctx.db.execute<{
        user_id: string | null;
        status: string;
        failure_reason: string | null;
      }>(sql`
        select user_id, status, failure_reason from identity_verifications
        where id = ${String(payload.checkId)}::uuid
      `);
      const check = rows[0];
      // Another try may already be under way: then there is no news to send.
      if (!check?.user_id || !["verified", "rejected"].includes(check.status)) {
        return;
      }
      await sendToUser(ctx, check.user_id, {
        dedupeKey: key("identity_decided", check.user_id),
        template: "identity_decided",
        data: (user) => ({
          recipientName: user.name,
          reason: check.status === "rejected" ? check.failure_reason : null,
        }),
      });
      return;
    }

    case "identity.call_requested":
    case "home_check.submitted": {
      const isHome = topic === "home_check.submitted";
      const checkId = String(payload.checkId);
      // Only while it still waits.
      const { rows } = await ctx.db.execute<{ name: string }>(sql`
        select coalesce(p.display_name, 'A member') as name
        from ${
          isHome
            ? sql`home_checks c join listings l on l.id = c.listing_id
              left join user_profiles p on p.user_id = l.owner_id`
            : sql`identity_verifications c
              left join user_profiles p on p.user_id = c.user_id`
        }
        where c.id = ${checkId}::uuid
          and c.status::text = ${isHome ? "submitted" : "pending"}
      `);
      if (!rows[0]) return;
      await sendTemplate(ctx, {
        dedupeKey: key("staff_todo", "operator"),
        to: { email: ctx.operatorEmail },
        template: "staff_todo",
        data: {
          task: isHome ? "home_check" : "identity_call",
          name: rows[0].name,
          path: isHome ? `/admin/homes/${checkId}` : "/admin/calls",
        },
      });
      return;
    }

    case "home_check.decided": {
      const { rows } = await ctx.db.execute<{
        owner_id: string;
        listing_id: string;
        title: string;
        city: string;
        status: string;
        reason: string | null;
      }>(sql`
        select l.owner_id, l.id as listing_id, l.title, l.city, c.status, c.reason
        from home_checks c join listings l on l.id = c.listing_id
        where c.id = ${String(payload.checkId)}::uuid
      `);
      const check = rows[0];
      // Taken back or moved since: that has its own news, or none.
      if (
        check?.status !== "verified" &&
        check?.status !== "rejected" &&
        check?.status !== "revoked"
      ) {
        return;
      }
      const result = check.status;
      await sendToUser(ctx, check.owner_id, {
        dedupeKey: key("home_check_decided", check.owner_id),
        template: "home_check_decided",
        data: (user) => ({
          recipientName: user.name,
          listingId: check.listing_id,
          home: check.title || check.city,
          result,
          reason: check.reason,
          bonus:
            payload.bonus === "given" || payload.bonus === "when_public"
              ? payload.bonus
              : null,
          points: BONUS_POINTS,
        }),
      });
      return;
    }

    case "membership.homes_hidden": {
      const userId = String(payload.userId);
      // They may have paid, or started to close their account, since.
      const { rows } = await ctx.db.execute<{ homes: number }>(sql`
        select count(*)::int as homes
        from listings l join users u on u.id = l.owner_id
        where l.owner_id = ${userId}::uuid and u.status = 'active'
          and l.membership_paused_at is not null
      `);
      const homes = rows[0]?.homes ?? 0;
      if (homes === 0) return;
      await sendToUser(ctx, userId, {
        dedupeKey: key("membership_ended", userId),
        template: "membership_ended",
        data: (user) => ({ recipientName: user.name, homes }),
      });
      return;
    }

    case "report.received":
    case "report.decided":
    case "report.lifted":
      await reportEvent(ctx, topic, String(payload.reportId), key);
      return;

    case "contract.withdrawn":
    case "contract.withdrawal_applied":
      await withdrawalEvent(ctx, topic, String(payload.withdrawalId), key);
      return;

    case "account.closing": {
      const userId = String(payload.userId);
      const { rows } = await ctx.db.execute<{
        closes_on: string;
        member: boolean;
      }>(sql`
        select to_char(u.delete_after at time zone 'UTC', 'YYYY-MM-DD') as closes_on,
               coalesce(s.plan = 'pro' and s.status <> 'canceled', false) as member
        from users u left join subscriptions s on s.user_id = u.id
        where u.id = ${userId}::uuid and u.status = 'pending_deletion'
      `);
      const closing = rows[0];
      if (!closing) return;
      await sendToUser(ctx, userId, {
        dedupeKey: key("account_closing", userId),
        template: "account_closing",
        data: (user) => ({
          recipientName: user.name,
          closesOn: closing.closes_on,
          hasMembership: closing.member,
        }),
      });
      return;
    }

    default:
      return;
  }
}

/**
 * To the address the member gave with their statement, whether or not it is
 * their account's.
 */
async function withdrawalEvent(
  ctx: MailContext,
  topic: "contract.withdrawn" | "contract.withdrawal_applied",
  withdrawalId: string,
  key: (template: string, userId: string) => string,
) {
  const { rows } = await ctx.db.execute<{
    name: string;
    email: string;
    locale: string;
    details: string | null;
    submitted_at: string;
    refund_amount: number | null;
    invoice: string | null;
    item: string | null;
    ordered_on: string | null;
    city: string | null;
    check_in: string | null;
    check_out: string | null;
  }>(sql`
    select w.name, w.email, w.locale, w.details, w.submitted_at,
           w.refund_amount, w.stripe_invoice_id as invoice, b.item,
           to_char(b.paid_at at time zone 'Europe/Bucharest', 'YYYY-MM-DD') as ordered_on,
           l.city, s.check_in::text, s.check_out::text
    from contract_withdrawals w
    left join billing_checkouts b on b.id = w.checkout_id
    left join exchanges e on e.id = b.exchange_id
    left join calendar_entries s on s.exchange_id = e.id
      and s.listing_id = case when e.host_id = b.user_id
                              then e.requester_listing_id
                              else e.host_listing_id end
    left join listings l on l.id = s.listing_id
    where w.id = ${withdrawalId}::uuid
    limit 1
  `);
  const row = rows[0];
  if (!row) return;
  const data: WithdrawalData = {
    name: row.name,
    email: row.email,
    submittedAt: new Date(row.submitted_at),
    details: row.details,
    purchase: row.item
      ? {
          item: row.item,
          orderedOn: row.ordered_on!,
          refundAmount: row.refund_amount ?? 0,
          partial: row.invoice !== null,
          stay: row.city
            ? {
                city: row.city,
                checkIn: row.check_in!,
                checkOut: row.check_out!,
              }
            : null,
        }
      : null,
  };
  if (topic === "contract.withdrawn" && !data.purchase) {
    // First, so that a bad address can't hold it up.
    await sendTemplate(ctx, {
      dedupeKey: key("withdrawal_new", "operator"),
      to: { email: ctx.operatorEmail },
      template: "withdrawal_new",
      data,
    });
  }
  const template =
    topic === "contract.withdrawn"
      ? "contract_withdrawn"
      : "withdrawal_applied";
  await sendTemplate(ctx, {
    dedupeKey: key(template, "member"),
    to: { email: row.email, locale: row.locale },
    template,
    data,
  });
}

async function reportEvent(
  ctx: MailContext,
  topic: "report.received" | "report.decided" | "report.lifted",
  reportId: string,
  key: (template: string, to: string) => string,
) {
  const { rows } = await ctx.db.execute<{
    reporter_email: string;
    category: ReportCategory;
    reported_id: string | null;
    reported_name: string | null;
    listing_id: string | null;
    home_title: string | null;
    measure: ReportMeasure | null;
    ground: string | null;
    decision: string | null;
    by_team: boolean;
  }>(sql`
    select exists (select 1 from users s
             where s.id = c.reporter_id and s.is_staff) as by_team,
           c.reporter_email, c.category, c.reported_id, c.listing_id,
           c.measure, c.ground, c.decision,
           p.display_name as reported_name, l.title as home_title
    from content_reports c
    left join user_profiles p on p.user_id = c.reported_id
    left join listings l on l.id = c.listing_id
    where c.id = ${reportId}::uuid
  `);
  const report = rows[0];
  if (!report) return;
  const { measure, reported_id: reportedId } = report;
  const reporter = { email: report.reporter_email };

  if (topic === "report.received") {
    // First, so that a bad reporter address can't hold it up.
    await sendTemplate(ctx, {
      dedupeKey: key("report_new", "operator"),
      to: { email: ctx.operatorEmail },
      template: "report_new",
      data: {
        reportId,
        category: reportCategoryLabels[report.category],
        about: report.reported_name ?? "something on Swapyx",
        urgent: report.category === "safety_risk",
      },
    });
    await sendTemplate(ctx, {
      dedupeKey: key("report_received", "reporter"),
      to: reporter,
      template: "report_received",
      data: { reportId },
    });
    return;
  }

  if (topic === "report.lifted") {
    if (!reportedId || !measure) return;
    await sendToUser(ctx, reportedId, {
      dedupeKey: key("report_lifted", reportedId),
      template: "report_lifted",
      data: (user) => ({
        recipientName: user.name,
        measure,
        home: report.listing_id
          ? { id: report.listing_id, title: report.home_title || "your home" }
          : null,
      }),
    });
    return;
  }

  // Our reasons go to the reported member only: the reporter doesn't learn
  // what happened to them, nor they who reported them.
  if (reportedId && measure) {
    await sendToUser(ctx, reportedId, {
      dedupeKey: key("report_measure", reportedId),
      template: "report_measure",
      data: (user) => ({
        recipientName: user.name,
        measure,
        home: report.home_title || null,
        ground: report.ground ?? "",
        decision: report.decision ?? "",
      }),
    });
  }
  // A case we opened ourselves has nobody else to tell.
  if (report.by_team) return;
  await sendTemplate(ctx, {
    dedupeKey: key("report_outcome", "reporter"),
    to: reporter,
    template: "report_outcome",
    data: {
      acted: measure !== null,
      decision: measure ? "" : (report.decision ?? ""),
    },
  });
}

/**
 * A new message: e-mail the other members of the conversation, but not if
 * they already read it (they were online), muted the conversation, or got
 * a message e-mail for it in the last 15 minutes.
 */
async function messageCreated(ctx: MailContext, messageId: string) {
  const { rows } = await ctx.db.execute<{
    conversation_id: string;
    exchange_id: string | null;
    seq: number;
    sender_id: string | null;
    body: string;
    created_at: Date;
    sender_name: string;
    home_city: string | null;
    client_id: string | null;
  }>(sql`
    select m.conversation_id, c.exchange_id, m.seq, m.sender_id, m.body, m.created_at, m.client_id,
           coalesce(p.display_name, 'A member') as sender_name, l.city as home_city
    from messages m
    join conversations c on c.id = m.conversation_id
    left join user_profiles p on p.user_id = m.sender_id
    left join exchanges e on e.id = c.exchange_id
    left join listings l on l.id = e.host_listing_id
    where m.id = ${messageId}::uuid
  `);
  const message = rows[0];
  if (!message || !message.sender_id) return;
  // The note sent with a request or with other dates is in that e-mail.
  if (/^(request|offer):/.test(message.client_id ?? "")) return;

  const { rows: readers } = await ctx.db.execute<{ user_id: string }>(sql`
    select user_id from conversation_participants
    where conversation_id = ${message.conversation_id}::uuid
      and user_id <> ${message.sender_id}::uuid
      and last_read_seq < ${message.seq}
      and (muted_until is null or muted_until < now())
  `);
  const window = Math.floor(
    new Date(message.created_at).getTime() / MESSAGE_EMAIL_WINDOW_MS,
  );
  const preview =
    message.body.length > 280
      ? `${message.body.slice(0, 277)}...`
      : message.body;

  for (const { user_id: userId } of readers) {
    await sendToUser(ctx, userId, {
      dedupeKey: `message:${message.conversation_id}:${userId}:${window}`,
      template: "message_received",
      data: (user) => ({
        recipientName: user.name,
        senderName: message.sender_name,
        exchangeId: message.exchange_id,
        conversationId: message.conversation_id,
        preview,
        homeCity: message.home_city,
      }),
    });
  }
}

// ── Scheduled e-mails ───────────────────────────────────────────────────

/** Reminders 7 days and 1 day before each check-in, to guest and host. */
export async function sendTripReminders(
  ctx: MailContext,
  today: string,
): Promise<number> {
  let sent = 0;
  for (const days of [7, 1]) {
    const { rows } = await ctx.db.execute<{
      entry_id: string;
      exchange_id: string;
      guest_id: string;
      owner_id: string;
    }>(sql`
      select c.id as entry_id, c.exchange_id, c.guest_id, l.owner_id
      from calendar_entries c
      join exchanges e on e.id = c.exchange_id and e.status = 'confirmed'
      join listings l on l.id = c.listing_id
      where c.kind = 'stay' and c.status = 'confirmed'
        and c.check_in = ${today}::date + ${days}::int
    `);
    for (const row of rows) {
      const exchange = await loadExchange(ctx, row.exchange_id);
      if (!exchange) continue;
      const { rows: entry } = await ctx.db.execute<{
        check_in: string;
        check_out: string;
        title: string;
        city: string;
      }>(sql`
        select c.check_in::text, c.check_out::text, l.title, l.city
        from calendar_entries c join listings l on l.id = c.listing_id
        where c.id = ${row.entry_id}::uuid
      `);
      const stay = entry[0]!;
      const names: Record<string, string> = {
        [exchange.requester_id]: exchange.requester_name,
        [exchange.host_id]: exchange.host_name,
      };
      for (const [userId, role] of [
        [row.guest_id, "guest"],
        [row.owner_id, "host"],
      ] as const) {
        const result = await sendToUser(ctx, userId, {
          dedupeKey: `trip:${row.entry_id}:${days}d:${userId}`,
          template: "trip_reminder",
          data: (user) => ({
            ...swapData(exchange, user),
            otherName:
              role === "guest" ? names[row.owner_id]! : names[row.guest_id]!,
            homeTitle: stay.title,
            homeCity: stay.city,
            checkIn: stay.check_in,
            checkOut: stay.check_out,
            otherHomeCity: null,
            otherCheckIn: null,
            otherCheckOut: null,
            daysLeft: days,
            role,
          }),
        });
        if (result.status === "sent") sent++;
      }
    }
  }
  return sent;
}

/** One reminder in the last 3 days of the review window, to whoever
 *  hasn't written yet. */
export async function sendReviewReminders(
  ctx: MailContext,
  now: Date = new Date(),
): Promise<number> {
  const { rows } = await ctx.db.execute<{
    exchange_id: string;
    user_id: string;
    other_name: string;
    home_city: string;
    completed_at: Date;
  }>(sql`
    select e.id as exchange_id, m.user_id, coalesce(p.display_name, 'your swap partner') as other_name,
           l.city as home_city, e.completed_at
    from exchanges e
    join listings l on l.id = e.host_listing_id
    cross join lateral (values (e.requester_id, e.host_id), (e.host_id, e.requester_id)) as m(user_id, other_id)
    left join user_profiles p on p.user_id = m.other_id
    where e.status = 'completed'
      and e.completed_at <= ${now.toISOString()}::timestamptz - make_interval(days => ${REVIEW_WINDOW_DAYS - 3}::int)
      and e.completed_at > ${now.toISOString()}::timestamptz - make_interval(days => ${REVIEW_WINDOW_DAYS}::int)
      and not exists (select 1 from reviews r where r.exchange_id = e.id and r.author_id = m.user_id)
  `);
  let sent = 0;
  for (const row of rows) {
    const closes =
      new Date(row.completed_at).getTime() + REVIEW_WINDOW_DAYS * DAY_MS;
    const daysLeft = Math.max(1, Math.ceil((closes - now.getTime()) / DAY_MS));
    const result = await sendToUser(ctx, row.user_id, {
      dedupeKey: `review-reminder:${row.exchange_id}:${row.user_id}`,
      template: "review_reminder",
      data: (user) => ({
        recipientName: user.name,
        otherName: row.other_name,
        exchangeId: row.exchange_id,
        daysLeft,
        homeCity: row.home_city,
      }),
    });
    if (result.status === "sent") sent++;
  }
  return sent;
}

/** One e-mail, 30 days before, for each bonus with points left to lose. */
export async function sendExpiryReminders(
  ctx: MailContext,
  now: Date = new Date(),
): Promise<number> {
  const { rows } = await ctx.db.execute<{ id: string; user_id: string }>(sql`
    select l.id, l.user_id from points_ledger l
    join points_accounts a on a.user_id = l.user_id and a.available > 0
    where l.expires_at > ${now.toISOString()}::timestamptz
      and l.expires_at <= ${now.toISOString()}::timestamptz + interval '31 days'
      and l.amount > 0
      and not exists (
        select 1 from email_deliveries d
        where d.dedupe_key = 'points-expiring:' || l.id
      )
  `);
  let sent = 0;
  for (const row of rows) {
    const bonus = (await bonusesLeft(ctx.db, row.user_id)).find(
      ({ ledgerId }) => ledgerId === row.id,
    );
    if (!bonus) continue;
    const result = await sendToUser(ctx, row.user_id, {
      dedupeKey: `points-expiring:${row.id}`,
      template: "points_expiring",
      data: (user) => ({
        recipientName: user.name,
        amount: bonus.left,
        expiresOn: bonus.expiresAt.toISOString().slice(0, 10),
      }),
    });
    if (result.status === "sent") sent++;
  }
  return sent;
}

/** How many days before a membership ends its member hears about it. */
const MEMBERSHIP_REMINDER_DAYS = [14, 3];

/**
 * Two e-mails before a membership ends that won't renew by itself: the free
 * months of the first homes, or a plan the member cancelled. Stripe sends
 * the ones about a payment to come.
 */
export async function sendMembershipReminders(
  ctx: MailContext,
  now: Date = new Date(),
): Promise<number> {
  const inDays = (days: number) => new Date(now.getTime() + days * DAY_MS);
  const ending = await endingMemberships(
    ctx.db,
    inDays(Math.max(...MEMBERSHIP_REMINDER_DAYS)),
    now,
  );
  let sent = 0;
  const failed: unknown[] = [];
  for (const { userId, endsAt, free, publicHomes } of ending) {
    // Only the nearest one, for a plan cancelled in its last days.
    const days = Math.min(
      ...MEMBERSHIP_REMINDER_DAYS.filter((d) => endsAt <= inDays(d)),
    );
    const endsOn = endsAt.toISOString().slice(0, 10);
    try {
      const result = await sendToUser(ctx, userId, {
        dedupeKey: `membership-ending:${userId}:${endsOn}:${days}d`,
        template: "membership_ending",
        data: (user) => ({
          recipientName: user.name,
          endsOn,
          free,
          homes: publicHomes,
        }),
      });
      if (result.status === "sent") sent++;
    } catch (error) {
      // One address that fails must not keep the others from hearing.
      failed.push(error);
    }
  }
  if (failed.length > 0) {
    throw new AggregateError(failed, "Some reminders were not sent");
  }
  return sent;
}
