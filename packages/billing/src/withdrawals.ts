import {
  DomainError,
  cancelExchangeIn,
  enqueue,
  inTransaction,
  toDateString,
  type Tx,
} from "@swapyx/core";
import {
  billingCheckouts,
  contractWithdrawals,
  subscriptions,
  users,
  type Database,
} from "@swapyx/db";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";
import Stripe from "stripe";
import { PRO_PRODUCT, catalogItems, type CatalogItem } from "./catalog";
import type { Billing } from "./checkout";
import { withdrawalDeadline } from "./deadline";
import { returnBonusesOf, syncSubscription } from "./sync";

/**
 * Withdrawing from a purchase online (OUG 34/2014, art. 11^1, from Directive
 * (EU) 2023/2673): no reasons asked, within 14 days.
 *
 * - A membership ends at once. The first payment goes back without the part
 *   for the days already used. During the trial there is nothing to return.
 * - Points bought for a stay go back in full and the stay is cancelled, until
 *   check-in: then they are used.
 *
 * The statement is saved first and Stripe is called after, so a member never
 * has to send it twice. Someone who can't sign in, or whose purchase we don't
 * recognise, sends it in their own words, and our team matches it.
 */

const DAY_MS = 86_400_000;

/** What the other member reads; the e-mails have it in their language. */
const STAY_REASON = "They withdrew from buying the points for this stay.";

const GONE = "You can't withdraw from this purchase any more.";

export type Contract = {
  checkoutId: string;
  item: CatalogItem | "booking";
  orderedAt: Date;
  /** The last day to withdraw, as YYYY-MM-DD; null while a trial or an
   *  unpaid first period lasts, because the 14 days haven't started. */
  lastDay: string | null;
  /** What was paid and what goes back, in cents. */
  paid: number;
  refund: number;
  currency: string;
  /** The stay that ends with it. */
  stay: { city: string; checkIn: string; checkOut: string } | null;
};

type Found = Contract & {
  exchangeId?: string;
  subscriptionId?: string;
  invoiceId?: string;
};

/** What goes back of a period's price; whole days used are kept. */
export function unusedPart(
  amount: number,
  period: { start: Date; end: Date },
  at: Date,
): number {
  const days = Math.round(
    (period.end.getTime() - period.start.getTime()) / DAY_MS,
  );
  const used = Math.max(
    0,
    Math.floor((at.getTime() - period.start.getTime()) / DAY_MS),
  );
  // Rounded in the member's favour.
  return Math.ceil((amount * Math.max(0, days - used)) / days);
}

const date = (seconds: number) => new Date(seconds * 1000);

async function findMembership(
  { db, stripe }: Billing,
  userId: string,
  at: Date,
): Promise<Found | null> {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  const subscriptionId = row?.stripeSubscriptionId;
  if (!subscriptionId || row.plan !== "pro" || row.status === "canceled") {
    return null;
  }
  const [checkout] = await db
    .select()
    .from(billingCheckouts)
    .where(
      and(
        eq(billingCheckouts.userId, userId),
        eq(billingCheckouts.status, "paid"),
        inArray(billingCheckouts.item, [...catalogItems]),
      ),
    )
    .orderBy(desc(billingCheckouts.paidAt))
    .limit(1);
  if (!checkout?.paidAt) return null;

  const found = {
    checkoutId: checkout.id,
    item: checkout.item as CatalogItem,
    orderedAt: checkout.paidAt,
    currency: checkout.currency,
    stay: null,
    subscriptionId,
  };
  const { data } = await stripe.invoices.list({
    subscription: subscriptionId,
    status: "paid",
    limit: 100,
  });
  const paidAt = (invoice: Stripe.Invoice) =>
    invoice.status_transitions.paid_at ?? invoice.created;
  // Newest first, and a trial's invoice is for nothing. Later payments are
  // renewals, which start no new 14 days.
  const first = data
    .filter((invoice) => invoice.amount_paid > 0)
    .sort((a, b) => paidAt(a) - paidAt(b))[0];
  if (!first) return { ...found, lastDay: null, paid: 0, refund: 0 };

  const deadline = withdrawalDeadline(date(paidAt(first)));
  if (at >= deadline.endsAt) return null;
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const period = subscription.items.data.find(
    ({ price }) => price.product === PRO_PRODUCT,
  );
  if (!period) return null;
  return {
    ...found,
    lastDay: deadline.lastDay,
    paid: first.amount_paid,
    refund: unusedPart(
      first.amount_paid,
      {
        start: date(period.current_period_start),
        end: date(period.current_period_end),
      },
      at,
    ),
    invoiceId: first.id,
  };
}

async function findStays(
  db: Database,
  userId: string,
  at: Date,
): Promise<Found[]> {
  const today = toDateString(new Date());
  const { rows } = await db.execute<{
    id: string;
    exchange_id: string;
    paid_at: string;
    amount: number;
    currency: string;
    city: string;
    check_in: string;
    check_out: string;
    first_day: string;
  }>(sql`
    select b.id, b.exchange_id, b.paid_at, b.amount, b.currency, l.city,
           s.check_in::text, s.check_out::text, f.first_day::text
    from billing_checkouts b
    join exchanges e on e.id = b.exchange_id and e.status = 'confirmed'
    -- The home the buyer stays in: the host's, unless the host is the buyer.
    join calendar_entries s on s.exchange_id = e.id
      and s.listing_id = case when e.host_id = b.user_id
                              then e.requester_listing_id
                              else e.host_listing_id end
    join listings l on l.id = s.listing_id
    cross join lateral (
      select min(check_in) as first_day from calendar_entries
      where exchange_id = e.id
    ) f
    where b.user_id = ${userId}::uuid and b.status = 'paid' and b.points > 0
      and b.refund_due_at is null and f.first_day > ${today}::date
    order by b.paid_at desc
  `);
  return rows.flatMap((row) => {
    const orderedAt = new Date(row.paid_at);
    const deadline = withdrawalDeadline(orderedAt);
    if (at >= deadline.endsAt) return [];
    // At the first check-in of the two the points are used.
    const dayBefore = new Date(Date.parse(row.first_day) - DAY_MS)
      .toISOString()
      .slice(0, 10);
    return {
      checkoutId: row.id,
      item: "booking",
      orderedAt,
      lastDay: dayBefore < deadline.lastDay ? dayBefore : deadline.lastDay,
      paid: row.amount,
      refund: row.amount,
      currency: row.currency,
      stay: { city: row.city, checkIn: row.check_in, checkOut: row.check_out },
      exchangeId: row.exchange_id,
    };
  });
}

async function findContracts(
  billing: Billing,
  userId: string,
  at: Date,
): Promise<Found[]> {
  const [membership, stays] = await Promise.all([
    findMembership(billing, userId, at),
    findStays(billing.db, userId, at),
  ]);
  const found = [...(membership ? [membership] : []), ...stays];
  if (found.length === 0) return [];
  const gone = await billing.db
    .select({ id: contractWithdrawals.checkoutId })
    .from(contractWithdrawals)
    .where(
      inArray(
        contractWithdrawals.checkoutId,
        found.map(({ checkoutId }) => checkoutId),
      ),
    );
  const withdrawn = new Set(gone.map(({ id }) => id));
  return found.filter(({ checkoutId }) => !withdrawn.has(checkoutId));
}

/** The purchases a member can withdraw from, as things stood at `at`. */
export async function withdrawableContracts(
  billing: Billing,
  userId: string,
  at: Date = new Date(),
): Promise<Contract[]> {
  const found = await findContracts(billing, userId, at);
  return found.map((one) => ({
    checkoutId: one.checkoutId,
    item: one.item,
    orderedAt: one.orderedAt,
    lastDay: one.lastDay,
    paid: one.paid,
    refund: one.refund,
    currency: one.currency,
    stay: one.stay,
  }));
}

/** Who withdraws and where they want the confirmation. */
export type Statement = { name: string; email: string; locale: string };

/** What the contract becomes once the statement is in. */
async function end(tx: Tx, userId: string, contract: Found) {
  if (!contract.exchangeId) return;
  await cancelExchangeIn(tx, {
    exchangeId: contract.exchangeId,
    actorId: userId,
    reason: STAY_REASON,
  });
}

/** What we know about the purchase, to settle it without the member. */
const settlement = (contract: Found) => ({
  checkoutId: contract.checkoutId,
  refundAmount: contract.refund,
  stripeSubscriptionId: contract.subscriptionId ?? null,
  stripeInvoiceId: contract.invoiceId ?? null,
  // The money for a stay goes back through the refunds of cancelled stays.
  settledAt: contract.exchangeId ? new Date() : null,
});

async function pick(
  billing: Billing,
  userId: string,
  checkoutId: string,
  at: Date,
): Promise<Found> {
  const contract = (await findContracts(billing, userId, at)).find(
    (one) => one.checkoutId === checkoutId,
  );
  if (!contract) throw new DomainError("STATE_CHANGED", GONE);
  return contract;
}

/**
 * A signed-in member withdraws from one of their purchases. Call
 * settleWithdrawals and sendDueRefunds after it.
 */
export async function withdrawFromContract(
  billing: Billing,
  input: Statement & { userId: string; checkoutId: string; now?: Date },
): Promise<{ submittedAt: Date }> {
  const now = input.now ?? new Date();
  const { userId } = input;
  const contract = await pick(billing, userId, input.checkoutId, now);
  await inTransaction(billing.db, async (tx) => {
    const [saved] = await tx
      .insert(contractWithdrawals)
      .values({
        userId,
        name: input.name,
        email: input.email,
        locale: input.locale,
        submittedAt: now,
        ...settlement(contract),
      })
      .onConflictDoNothing()
      .returning({ id: contractWithdrawals.id });
    if (!saved) throw new DomainError("STATE_CHANGED", GONE);
    await end(tx, userId, contract);
    await enqueue(tx, "contract.withdrawn", { withdrawalId: saved.id });
  });
  return { submittedAt: now };
}

/** A withdrawal in the member's own words, for our team to match. */
export async function sendWithdrawal(
  db: Database,
  input: Statement & { userId: string | null; details: string; now?: Date },
): Promise<{ submittedAt: Date }> {
  const now = input.now ?? new Date();
  await inTransaction(db, async (tx) => {
    const [saved] = await tx
      .insert(contractWithdrawals)
      .values({
        userId: input.userId,
        name: input.name,
        email: input.email,
        locale: input.locale,
        details: input.details,
        submittedAt: now,
      })
      .returning({ id: contractWithdrawals.id });
    await enqueue(tx, "contract.withdrawn", { withdrawalId: saved!.id });
  });
  return { submittedAt: now };
}

/**
 * Ends the memberships that members withdrew from and returns the money.
 * Runs right after, and again from the scheduled jobs, so a failure is only
 * a delay; the idempotency key keeps two runs from paying twice.
 */
export async function settleWithdrawals({
  db,
  stripe,
}: Billing): Promise<number> {
  const due = await db
    .select()
    .from(contractWithdrawals)
    .where(
      and(
        isNull(contractWithdrawals.settledAt),
        isNotNull(contractWithdrawals.checkoutId),
      ),
    )
    .orderBy(asc(contractWithdrawals.submittedAt))
    .limit(50);
  let settled = 0;
  for (const row of due) {
    try {
      if (row.stripeSubscriptionId) {
        await endSubscription({ db, stripe }, row.stripeSubscriptionId);
      }
      if (row.stripeInvoiceId) {
        if (row.refundAmount) {
          await refundInvoice(
            stripe,
            row.id,
            row.stripeInvoiceId,
            row.refundAmount,
          );
        }
        // Stripe's news of a partial refund leaves the bonuses alone.
        await inTransaction(db, (tx) =>
          returnBonusesOf(tx, row.stripeInvoiceId!),
        );
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "billing.withdrawal_not_settled",
          withdrawalId: row.id,
          message: error instanceof Error ? error.message : String(error),
        }),
      );
      continue;
    }
    await db
      .update(contractWithdrawals)
      .set({ settledAt: new Date() })
      .where(eq(contractWithdrawals.id, row.id));
    settled++;
  }
  return settled;
}

async function endSubscription({ db, stripe }: Billing, id: string) {
  const subscription = await stripe.subscriptions.retrieve(id);
  if (subscription.status !== "canceled") await stripe.subscriptions.cancel(id);
  const { customer } = subscription;
  await inTransaction(db, (tx) =>
    syncSubscription(
      tx,
      stripe,
      typeof customer === "string" ? customer : customer.id,
      id,
    ),
  );
}

async function refundInvoice(
  stripe: Stripe,
  withdrawalId: string,
  invoice: string,
  amount: number,
) {
  const { data } = await stripe.invoicePayments.list({
    invoice,
    status: "paid",
  });
  const intent = data[0]?.payment.payment_intent;
  if (!intent) throw new Error(`Invoice ${invoice} has no payment.`);
  try {
    await stripe.refunds.create(
      {
        payment_intent: typeof intent === "string" ? intent : intent.id,
        amount,
        metadata: { withdrawalId },
      },
      { idempotencyKey: `withdrawal:${withdrawalId}` },
    );
  } catch (error) {
    const done =
      error instanceof Stripe.errors.StripeError &&
      error.code === "charge_already_refunded";
    if (!done) throw error;
  }
}

// ── For our team ────────────────────────────────────────────────────────

export type OpenWithdrawal = {
  id: string;
  name: string;
  email: string;
  details: string;
  submittedAt: Date;
  /** The account it may be about, by sign-in or by the e-mail address. */
  member: { id: string; signedIn: boolean } | null;
};

/** Withdrawals waiting for a person, the oldest first. */
export async function openWithdrawals(db: Database): Promise<OpenWithdrawal[]> {
  const rows = await db
    .select({ withdrawal: contractWithdrawals, byEmail: users.id })
    .from(contractWithdrawals)
    .leftJoin(users, sql`lower(${users.email}) = ${contractWithdrawals.email}`)
    .where(
      and(
        isNull(contractWithdrawals.settledAt),
        isNull(contractWithdrawals.checkoutId),
      ),
    )
    .orderBy(asc(contractWithdrawals.submittedAt));
  return rows.map(({ withdrawal, byEmail }) => {
    const id = withdrawal.userId ?? byEmail;
    return {
      id: withdrawal.id,
      name: withdrawal.name,
      email: withdrawal.email,
      details: withdrawal.details ?? "",
      submittedAt: withdrawal.submittedAt,
      member: id ? { id, signedIn: withdrawal.userId !== null } : null,
    };
  });
}

const HANDLED = "This withdrawal is already handled.";

/** Our team found the purchase: it ends as if picked by the member then. */
export async function matchWithdrawal(
  billing: Billing,
  input: { withdrawalId: string; checkoutId: string; staffId: string },
): Promise<void> {
  const open = (await openWithdrawals(billing.db)).find(
    ({ id }) => id === input.withdrawalId,
  );
  if (!open?.member) throw new DomainError("STATE_CHANGED", HANDLED);
  const userId = open.member.id;
  const contract = await pick(
    billing,
    userId,
    input.checkoutId,
    open.submittedAt,
  );
  await inTransaction(billing.db, async (tx) => {
    const [saved] = await tx
      .update(contractWithdrawals)
      .set({ userId, handledBy: input.staffId, ...settlement(contract) })
      .where(stillOpen(open.id))
      .returning({ id: contractWithdrawals.id });
    if (!saved) throw new DomainError("STATE_CHANGED", HANDLED);
    await end(tx, userId, contract);
    await enqueue(tx, "contract.withdrawal_applied", { withdrawalId: open.id });
  });
}

/** Closes one that was dealt with by hand, or that asks for nothing. */
export async function closeWithdrawal(
  db: Database,
  input: { withdrawalId: string; staffId: string; note: string },
): Promise<void> {
  const note = input.note.trim();
  if (!note) throw new DomainError("INVALID", "Say what you did about it.");
  const closed = await db
    .update(contractWithdrawals)
    .set({ settledAt: new Date(), handledBy: input.staffId, note })
    .where(stillOpen(input.withdrawalId))
    .returning({ id: contractWithdrawals.id });
  if (closed.length === 0) throw new DomainError("STATE_CHANGED", HANDLED);
}

const stillOpen = (id: string) =>
  and(
    eq(contractWithdrawals.id, id),
    isNull(contractWithdrawals.settledAt),
    isNull(contractWithdrawals.checkoutId),
  );
