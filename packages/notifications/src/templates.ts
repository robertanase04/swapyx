import type { ReportMeasure } from "@swapyx/validation";
import { knownTextIn, type Words } from "./words";
import type { EmailContent } from "./layout";

/**
 * Every e-mail Swapyx sends, as data in and words out. Templates don't
 * read the database: dispatch.ts gathers what they need, which keeps them
 * easy to preview (each has a sample) and to test.
 *
 * The words are in packages/i18n/emails, one file per language; `words`
 * has them in the reader's language.
 */

/** Answers complaints about our decisions; the Terms name it too. */
const LEGAL_EMAIL = "legal@swapyx.com";

const SAMPLE_ID = "0193f6a0-0000-7000-8000-000000000001";

export type EmailCategory =
  | "swap_requests"
  | "messages"
  | "trip_reminders"
  | "matches"
  | "reviews"
  | "points"
  | "news"
  /** Sign-in codes, password resets, security alerts: always sent. */
  | "security";

export type Rendered = { subject: string; content: EmailContent };

type Url = (path: string) => string;

export type SwapData = {
  exchangeId: string;
  recipientName: string;
  otherName: string;
  kind: "reciprocal" | "points";
  /** The home the recipient's trip, or the other member's trip, is about. */
  homeTitle: string;
  homeCity: string;
  checkIn: string;
  checkOut: string;
  /** Reciprocal: the other half of the swap, if any. */
  otherHomeCity?: string | null;
  otherCheckIn?: string | null;
  otherCheckOut?: string | null;
  /** What the recipient pays, or gets; in a swap the difference. */
  pointsTotal: number;
  youPay: boolean;
};

type Template<D> = {
  category: EmailCategory;
  /** Contains a secret (a code, a reset link): the body is never stored. */
  sensitive?: boolean;
  /** Why this e-mail came, when it isn't about the reader's own account. */
  reason?: string;
  /** Not translated: the whole e-mail, footer too, stays in English. */
  englishOnly?: boolean;
  render(data: D, url: Url, words: Words): Rendered;
  sample: D;
};

export function nights(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
}

function stay({ t, date }: Words, checkIn: string, checkOut: string): string {
  return t("details.stay", {
    from: date(checkIn),
    to: date(checkOut),
    nights: nights(checkIn, checkOut),
  });
}

function swapDetails(data: SwapData, words: Words): EmailContent["details"] {
  const { t } = words;
  const rows = [
    {
      label: t("details.home"),
      value: `${data.homeTitle}, ${data.homeCity}`,
    },
    {
      label: t("details.dates"),
      value: stay(words, data.checkIn, data.checkOut),
    },
  ];
  if (data.kind === "points") {
    rows.push({
      label: t("details.points"),
      value: t("details.amount", { points: data.pointsTotal }),
    });
  } else if (data.otherHomeCity && data.otherCheckIn && data.otherCheckOut) {
    rows.push({
      label: t("details.otherHome", { city: data.otherHomeCity }),
      value: stay(words, data.otherCheckIn, data.otherCheckOut),
    });
    if (data.pointsTotal > 0) {
      rows.push({
        label: t("details.difference"),
        value: t(data.youPay ? "details.youPay" : "details.youGet", {
          points: data.pointsTotal,
        }),
      });
    }
  }
  return rows;
}

/** Homes in the same place on the same dates. */
const otherHomes = (data: SwapData, url: Url, { t }: Words) => ({
  label: t("actions.homesIn", { city: data.homeCity }),
  url: url(
    `/explore?q=${encodeURIComponent(data.homeCity)}&checkIn=${data.checkIn}&checkOut=${data.checkOut}`,
  ),
});

const swapUrl = (data: { exchangeId: string }, url: Url) =>
  url(`/swaps?exchange=${data.exchangeId}`);

const sampleSwap: SwapData = {
  exchangeId: "0193f6a0-0000-7000-8000-000000000001",
  recipientName: "Ana",
  otherName: "João",
  kind: "reciprocal",
  homeTitle: "Sunny flat above the river with a real office",
  homeCity: "Lisbon",
  checkIn: "2027-03-01",
  checkOut: "2027-03-29",
  otherHomeCity: "Cluj-Napoca",
  otherCheckIn: "2027-04-05",
  otherCheckOut: "2027-05-03",
  pointsTotal: 0,
  youPay: false,
};

/** What the packages write when they cancel on behalf of a member. */
const CORE_REASONS: Record<
  string,
  | "cancelled.closingReason"
  | "cancelled.inactiveReason"
  | "withdrawal.otherReason"
> = {
  "They are closing their Swapyx account.": "cancelled.closingReason",
  "Their Swapyx account is no longer active.": "cancelled.inactiveReason",
  "They withdrew from buying the points for this stay.":
    "withdrawal.otherReason",
};

const ACCOUNT_LINKS = {
  confirm_email: "confirm",
  account_exists: "exists",
  reset_password: "reset",
  password_changed: "changed",
  confirm_new_email: "newEmail",
  email_changed: "moved",
} as const;
/** These share their button and closing line. */
const SECURITY_CHANGES = {
  two_factor_enabled: "twoStepOn",
  two_factor_disabled: "twoStepOff",
  passkey_added: "passkeyAdded",
  passkey_removed: "passkeyRemoved",
} as const;
type AccountLink = keyof typeof ACCOUNT_LINKS | keyof typeof SECURITY_CHANGES;

const POINTS = new Intl.NumberFormat("en-GB");
const MONTHS = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

/** A member's withdrawal from a purchase, as they sent it. */
export type WithdrawalData = {
  name: string;
  email: string;
  submittedAt: Date;
  /** Null until our team finds the purchase their words are about. */
  purchase: {
    item: string;
    /** YYYY-MM-DD */
    orderedOn: string;
    refundAmount: number;
    /** Whether they pay for days they used. */
    partial: boolean;
    stay: { city: string; checkIn: string; checkOut: string } | null;
  } | null;
  /** The purchase in their own words. */
  details: string | null;
};

const sampleWithdrawal: WithdrawalData = {
  name: "Ana Pop",
  email: "ana@example.com",
  submittedAt: new Date("2027-01-12T12:05:09Z"),
  purchase: {
    item: "pro_yearly",
    orderedOn: "2027-01-05",
    refundAmount: 7749,
    partial: true,
    stay: null,
  },
  details: null,
};

/** What happened to the contract, and to the money. */
function withdrawalOutcome(
  { purchase }: WithdrawalData,
  { t, euros }: Words,
): string[] {
  if (!purchase) return [t("withdrawal.open")];
  const amount = euros(purchase.refundAmount);
  if (purchase.stay) {
    return [t("withdrawal.stay", { amount }), t("withdrawal.refundHow")];
  }
  if (purchase.refundAmount === 0 && !purchase.partial) {
    return [t("withdrawal.unpaid")];
  }
  return [t("withdrawal.pro", { amount }), t("withdrawal.refundHow")];
}

/** The content of the statement and when it was sent: art. 11^1 asks that
 *  the confirmation repeats both. */
function withdrawalDetails(
  d: WithdrawalData,
  words: Words,
): EmailContent["details"] {
  const { t } = words;
  const { purchase } = d;
  const contract = [];
  if (purchase?.stay) {
    contract.push(t("withdrawal.booking", { city: purchase.stay.city }));
  } else if (purchase) {
    contract.push(
      t(
        purchase.item === "pro_yearly"
          ? "withdrawal.pro_yearly"
          : "withdrawal.pro_monthly",
      ),
    );
  }
  if (d.details) contract.push(d.details);
  return [
    { label: t("withdrawal.name"), value: d.name },
    { label: t("withdrawal.contract"), value: contract.join(". ") },
    ...(purchase?.stay
      ? [
          {
            label: t("details.dates"),
            value: stay(words, purchase.stay.checkIn, purchase.stay.checkOut),
          },
        ]
      : []),
    ...(purchase
      ? [
          {
            label: t("withdrawal.ordered"),
            value: words.longDate(purchase.orderedOn),
          },
        ]
      : []),
    { label: t("withdrawal.sent"), value: words.moment(d.submittedAt) },
    { label: t("withdrawal.sentTo"), value: d.email },
  ];
}

function define<D>(template: Template<D>): Template<D> {
  return template;
}

export const templates = {
  // ── Swaps ──────────────────────────────────────────────────────────
  exchange_requested: define<
    SwapData & { note: string; hoursToAnswer: number }
  >({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      note: "Hi Ana! I work remotely and would love to spend March in Cluj. Happy to show you around Lisbon in return.",
      hoursToAnswer: 72,
    },
    render: (d, url, words) => {
      const { t } = words;
      const hours = d.hoursToAnswer;
      const name = d.otherName;
      const points = d.kind === "points";
      return {
        subject: t(
          points ? "requested.subjectPoints" : "requested.subjectSwap",
          {
            name,
          },
        ),
        content: {
          preheader: t("requested.preheader", {
            stay: stay(words, d.checkIn, d.checkOut),
            hours,
          }),
          heading: t("requested.heading", { name }),
          paragraphs: [
            t(points ? "requested.bodyPoints" : "requested.bodySwap", {
              you: d.recipientName,
              name,
            }),
          ],
          details: swapDetails(d, words),
          quote: { text: d.note, by: name },
          cta: { label: t("requested.cta"), url: swapUrl(d, url) },
          footnote: t("requested.footnote", { hours }),
        },
      };
    },
  }),

  exchange_dates_proposed: define<SwapData & { note: string | null }>({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      note: "The first week of March is hard for me. Would these dates work for you?",
    },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      // In a swap the points may have changed instead of the dates.
      const points = d.kind === "points";
      return {
        subject: t(points ? "proposed.subjectPoints" : "proposed.subjectSwap", {
          name,
        }),
        content: {
          preheader: t("proposed.preheader", {
            stay: stay(words, d.checkIn, d.checkOut),
          }),
          heading: t(
            points ? "proposed.subjectPoints" : "proposed.headingSwap",
            { name },
          ),
          paragraphs: [
            t(points ? "proposed.bodyPoints" : "proposed.bodySwap", {
              you: d.recipientName,
              name,
            }),
          ],
          details: swapDetails(d, words),
          quote: d.note ? { text: d.note, by: name } : undefined,
          cta: { label: t("proposed.cta"), url: swapUrl(d, url) },
          footnote: t("proposed.footnote"),
        },
      };
    },
  }),

  exchange_awaiting_payment: define<
    SwapData & {
      hoursToPay: number;
      /** Their membership still needs its first payment. */
      needsMembership: boolean;
    }
  >({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      kind: "points",
      pointsTotal: 847,
      hoursToPay: 24,
      needsMembership: false,
    },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      const hours = d.hoursToPay;
      return {
        subject: t(
          d.needsMembership
            ? "awaitingPayment.subjectMembership"
            : "awaitingPayment.subjectPoints",
          { name },
        ),
        content: {
          preheader: t("awaitingPayment.preheader", { hours }),
          heading: t("awaitingPayment.heading", { name }),
          paragraphs: [
            t(
              d.needsMembership
                ? "awaitingPayment.bodyMembership"
                : "awaitingPayment.bodyPoints",
              { you: d.recipientName, city: d.homeCity },
            ),
          ],
          details: swapDetails(d, words),
          cta: { label: t("awaitingPayment.cta"), url: swapUrl(d, url) },
          footnote: t("awaitingPayment.footnote", { hours }),
        },
      };
    },
  }),

  exchange_payment_returned: define<SwapData & { amount: number }>({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      kind: "points",
      pointsTotal: 847,
      amount: 4070,
    },
    render: (d, url, words) => {
      const { t } = words;
      const amount = words.euros(d.amount);
      return {
        subject: t("paymentReturned.subject", { amount }),
        content: {
          preheader: t("paymentReturned.preheader"),
          heading: t("paymentReturned.heading"),
          paragraphs: [
            t("paymentReturned.why", { city: d.homeCity }),
            t("paymentReturned.how", { amount }),
          ],
          details: swapDetails(d, words),
          cta: { label: t("actions.openSwaps"), url: swapUrl(d, url) },
        },
      };
    },
  }),

  exchange_not_paid: define<SwapData & { youWereHost: boolean }>({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      kind: "points",
      pointsTotal: 847,
      youWereHost: false,
    },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      return {
        subject: d.youWereHost
          ? t("notPaid.subjectHost", { name })
          : t("notPaid.subjectGuest", { city: d.homeCity }),
        content: {
          preheader: t("notPaid.preheader"),
          heading: t("notPaid.heading"),
          paragraphs: [
            t(d.youWereHost ? "notPaid.bodyHost" : "notPaid.bodyGuest", {
              name,
            }),
          ],
          details: swapDetails(d, words),
          cta: { label: t("actions.openSwaps"), url: swapUrl(d, url) },
        },
      };
    },
  }),

  exchange_confirmed: define<
    SwapData & {
      youWereHost: boolean;
      /** The host had said yes; the guest then bought the missing points. */
      guestPaid: boolean;
    }
  >({
    category: "swap_requests",
    sample: { ...sampleSwap, youWereHost: false, guestPaid: false },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      const city = d.homeCity;
      return {
        subject: t("confirmed.subject", {
          what: d.youWereHost ? name : city,
          date: words.date(d.checkIn),
        }),
        content: {
          preheader: d.guestPaid
            ? t("confirmed.preheaderPaid")
            : t("confirmed.preheaderAccepted", { name }),
          heading: d.youWereHost
            ? t("confirmed.headingHost", { name, city })
            : t("confirmed.headingGuest", { city }),
          paragraphs: [
            t(
              d.guestPaid
                ? "confirmed.bodyPaid"
                : d.youWereHost
                  ? "confirmed.bodyDates"
                  : "confirmed.bodyRequest",
              { name },
            ),
          ],
          details: swapDetails(d, words),
          cta: { label: t("confirmed.cta"), url: swapUrl(d, url) },
          footnote:
            d.pointsTotal === 0
              ? undefined
              : d.youPay
                ? t("confirmed.footnotePay", { name })
                : t("confirmed.footnoteGet"),
        },
      };
    },
  }),

  exchange_declined: define<SwapData>({
    category: "swap_requests",
    sample: sampleSwap,
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      return {
        subject: t("declined.subject", { name }),
        content: {
          preheader: t("declined.preheader"),
          heading: t("declined.heading"),
          paragraphs: [
            t("declined.why", { name, city: d.homeCity }),
            t("declined.others"),
          ],
          details: swapDetails(d, words),
          cta: otherHomes(d, url, words),
        },
      };
    },
  }),

  exchange_withdrawn: define<SwapData>({
    category: "swap_requests",
    sample: sampleSwap,
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      return {
        subject: t("withdrawn.subject", { name }),
        content: {
          preheader: t("withdrawn.datesFree"),
          heading: t("withdrawn.heading"),
          paragraphs: [t("withdrawn.body", { name })],
          details: swapDetails(d, words),
          cta: { label: t("actions.openSwaps"), url: swapUrl(d, url) },
        },
      };
    },
  }),

  exchange_expired: define<
    SwapData & {
      reason: "no_answer" | "dates_taken";
      /** The recipient is the one who didn't answer. */
      missedByYou: boolean;
      youWereHost: boolean;
    }
  >({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      reason: "no_answer",
      missedByYou: false,
      youWereHost: false,
    },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      const city = d.homeCity;
      const details = swapDetails(d, words);
      const cta = { label: t("actions.openSwaps"), url: swapUrl(d, url) };
      if (d.missedByYou && !d.youWereHost) {
        return {
          subject: t("notPaid.subjectGuest", { city }),
          content: {
            preheader: t("expired.guestMissedPreheader", { name }),
            heading: t("expired.guestMissedHeading"),
            paragraphs: [t("expired.guestMissedBody", { name, city })],
            details,
            cta,
          },
        };
      }
      if (!d.missedByYou && d.youWereHost) {
        return {
          subject: t("expired.hostUnansweredSubject", { name }),
          content: {
            preheader: t("expired.hostUnansweredPreheader"),
            heading: t("expired.noAnswer"),
            paragraphs: [t("expired.hostUnansweredBody", { name })],
            details,
            cta,
          },
        };
      }
      if (d.missedByYou) {
        return {
          subject: t("expired.hostMissedSubject", { name }),
          content: {
            preheader: t("expired.hostMissedPreheader"),
            heading: t("expired.hostMissedHeading"),
            paragraphs: [t("expired.hostMissedBody", { name })],
            details,
            cta,
          },
        };
      }
      const taken = d.reason === "dates_taken";
      return {
        subject: t(taken ? "expired.takenSubject" : "notPaid.subjectGuest", {
          city,
        }),
        content: {
          preheader: t("declined.others"),
          heading: t(taken ? "expired.takenHeading" : "expired.noAnswer"),
          paragraphs: [
            t(taken ? "expired.takenBody" : "expired.unansweredBody", { name }),
          ],
          details,
          cta: otherHomes(d, url, words),
        },
      };
    },
  }),

  exchange_cancelled: define<
    SwapData & {
      reason: string | null;
      pointsReturned: number;
      /** Euro cents, for the points bought for this stay. */
      moneyReturned: number;
    }
  >({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      reason: "A family emergency, I'm so sorry.",
      pointsReturned: 0,
      moneyReturned: 0,
    },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      const known = d.reason ? CORE_REASONS[d.reason] : undefined;
      const reason = known ? t(known) : d.reason;
      return {
        subject: t("cancelled.subject", { name }),
        content: {
          preheader: t("withdrawn.datesFree"),
          heading: t("cancelled.heading"),
          paragraphs: [
            t("cancelled.body", { name }),
            ...(d.pointsReturned > 0
              ? [t("cancelled.pointsBack", { points: d.pointsReturned })]
              : []),
            ...(d.moneyReturned > 0
              ? [
                  t("cancelled.moneyBack", {
                    amount: words.euros(d.moneyReturned),
                  }),
                ]
              : []),
          ],
          details: swapDetails(d, words),
          quote: reason ? { text: reason, by: name } : undefined,
          cta: { label: t("cancelled.cta"), url: url("/explore") },
          footnote: t("cancelled.footnote"),
        },
      };
    },
  }),

  exchange_completed: define<SwapData & { reviewDays: number }>({
    category: "reviews",
    sample: { ...sampleSwap, reviewDays: 14 },
    render: (d, url, { t }) => {
      const name = d.otherName;
      const days = d.reviewDays;
      return {
        subject: t("completed.subject", { city: d.homeCity, name }),
        content: {
          preheader: t("completed.preheader", { days }),
          heading: t("completed.heading"),
          paragraphs: [t("completed.body", { name })],
          cta: {
            label: t("actions.writeReview"),
            url: url(`/account/history/${d.exchangeId}/review`),
          },
          footnote: t("completed.footnote", { days }),
        },
      };
    },
  }),

  trip_reminder: define<
    SwapData & { daysLeft: number; role: "guest" | "host" }
  >({
    category: "trip_reminders",
    sample: { ...sampleSwap, daysLeft: 7, role: "guest" },
    render: (d, url, words) => {
      const { t } = words;
      const name = d.otherName;
      const city = d.homeCity;
      const days = d.daysLeft;
      const details = swapDetails(d, words);
      return d.role === "guest"
        ? {
            subject: t("trip.guestSubject", { city, days }),
            content: {
              preheader: t("trip.guestPreheader", { name, days }),
              heading: t("trip.guestHeading", { city, days }),
              paragraphs: [t("trip.guestBody", { name, days })],
              details,
              cta: { label: t("trip.guestCta"), url: swapUrl(d, url) },
            },
          }
        : {
            subject: t("trip.hostSubject", { name, days }),
            content: {
              preheader: t("trip.hostPreheader"),
              heading: t("trip.hostHeading", { days }),
              paragraphs: [t("trip.hostBody", { name, days })],
              details,
              cta: { label: t("trip.hostCta"), url: swapUrl(d, url) },
            },
          };
    },
  }),

  // ── Messages ───────────────────────────────────────────────────────
  message_received: define<{
    recipientName: string;
    senderName: string;
    exchangeId: string | null;
    conversationId: string;
    preview: string;
    homeCity: string | null;
  }>({
    category: "messages",
    sample: {
      recipientName: "Ana",
      senderName: "João",
      exchangeId: sampleSwap.exchangeId,
      conversationId: "0193f6a0-0000-7000-8000-000000000002",
      preview:
        "Great! I'll leave the keys with my neighbour on the second floor. Do you need a parking spot?",
      homeCity: "Lisbon",
    },
    render: (d, url, { t }) => {
      const name = d.senderName;
      return {
        subject: t("message.subject", { name }),
        content: {
          preheader: d.preview.slice(0, 90),
          heading: t("message.heading", { name }),
          paragraphs: d.homeCity
            ? [t("message.about", { city: d.homeCity })]
            : [],
          quote: { text: d.preview, by: name },
          cta: {
            label: t("message.cta"),
            url: url(`/messages/${d.conversationId}`),
          },
          footnote: t("message.footnote"),
        },
      };
    },
  }),

  // ── Points ─────────────────────────────────────────────────────────
  points_earned: define<{
    recipientName: string;
    guestName: string;
    amount: number;
    balance: number;
  }>({
    category: "points",
    sample: {
      recipientName: "João",
      guestName: "Ana",
      amount: 1680,
      balance: 2920,
    },
    render: (d, url, { t }) => {
      const points = d.amount;
      return {
        subject: t("pointsEarned.subject", { points }),
        content: {
          preheader: t("pointsEarned.preheader", { points: d.balance }),
          heading: t("pointsEarned.heading", { points }),
          paragraphs: [t("pointsEarned.body", { name: d.guestName })],
          details: [
            {
              label: t("pointsEarned.balance"),
              value: t("details.amount", { points: d.balance }),
            },
          ],
          cta: { label: t("pointsEarned.cta"), url: url("/account/wallet") },
        },
      };
    },
  }),

  points_expiring: define<{
    recipientName: string;
    amount: number;
    expiresOn: string;
  }>({
    category: "points",
    sample: { recipientName: "João", amount: 500, expiresOn: "2027-03-01" },
    render: (d, url, words) => {
      const { t } = words;
      const points = d.amount;
      const date = words.longDate(d.expiresOn);
      return {
        subject: t("pointsExpiring.subject", { points, date }),
        content: {
          preheader: t("pointsExpiring.preheader"),
          heading: t("pointsExpiring.heading", { points }),
          paragraphs: [
            t("pointsExpiring.body", { you: d.recipientName, points, date }),
          ],
          cta: { label: t("pointsExpiring.cta"), url: url("/explore") },
        },
      };
    },
  }),

  // ── Matches ────────────────────────────────────────────────────────
  new_matches: define<{
    recipientName: string;
    /** The best first; at least one. */
    homes: {
      id: string;
      title: string;
      city: string;
      hostName: string;
      /** The host wants the reader's city, and the reader theirs. */
      twoWay: boolean;
    }[];
  }>({
    category: "matches",
    sample: {
      recipientName: "Ana",
      homes: [
        {
          id: SAMPLE_ID,
          title: "Bright flat with a desk",
          city: "Lisbon",
          hostName: "João",
          twoWay: true,
        },
        {
          id: SAMPLE_ID,
          title: "Garden studio near the park",
          city: "Berlin",
          hostName: "Mira",
          twoWay: false,
        },
      ],
    },
    render: (d, url, { t }) => {
      const count = d.homes.length;
      const city = d.homes[0]!.city;
      const subject = t("newMatches.subject", { count, city });
      return {
        subject,
        content: {
          preheader: t("newMatches.preheader"),
          heading: subject,
          paragraphs: [t("newMatches.body", { you: d.recipientName, count })],
          details: d.homes.map((home) => ({
            label: home.city,
            value: t(home.twoWay ? "newMatches.twoWay" : "newMatches.home", {
              title: home.title,
              name: home.hostName,
            }),
            url: url(`/homes/${home.id}`),
          })),
          cta: {
            label: t("newMatches.cta"),
            url: url("/explore?sort=newest"),
          },
        },
      };
    },
  }),

  // ── Reviews ────────────────────────────────────────────────────────
  review_received: define<{
    recipientName: string;
    authorName: string;
    exchangeId: string;
    daysLeft: number;
  }>({
    category: "reviews",
    sample: {
      recipientName: "Ana",
      authorName: "João",
      exchangeId: sampleSwap.exchangeId,
      daysLeft: 11,
    },
    render: (d, url, { t }) => {
      const name = d.authorName;
      const days = d.daysLeft;
      return {
        subject: t("reviewReceived.subject", { name }),
        content: {
          preheader: t("reviewReceived.preheader", { days }),
          heading: t("reviewReceived.heading", { name }),
          paragraphs: [t("reviewReceived.body")],
          cta: {
            label: t("actions.writeReview"),
            url: url(`/account/history/${d.exchangeId}/review`),
          },
          footnote: t("reviewReceived.footnote", { name, days }),
        },
      };
    },
  }),

  review_reminder: define<{
    recipientName: string;
    otherName: string;
    exchangeId: string;
    daysLeft: number;
    homeCity: string;
  }>({
    category: "reviews",
    sample: {
      recipientName: "Ana",
      otherName: "João",
      exchangeId: sampleSwap.exchangeId,
      daysLeft: 3,
      homeCity: "Lisbon",
    },
    render: (d, url, { t }) => {
      const name = d.otherName;
      const days = d.daysLeft;
      return {
        subject: t("reviewReminder.subject", { days, name }),
        content: {
          preheader: t("reviewReminder.preheader"),
          heading: t("reviewReminder.heading"),
          paragraphs: [
            t("reviewReminder.body", { name, city: d.homeCity, days }),
          ],
          cta: {
            label: t("actions.writeReview"),
            url: url(`/account/history/${d.exchangeId}/review`),
          },
        },
      };
    },
  }),

  reviews_published: define<{
    recipientName: string;
    otherName: string;
    exchangeId: string;
    /** The review about the recipient, if the other member wrote one. */
    rating: number | null;
    body: string | null;
  }>({
    category: "reviews",
    sample: {
      recipientName: "Ana",
      otherName: "João",
      exchangeId: sampleSwap.exchangeId,
      rating: 5,
      body: "Ana left the flat spotless and even fixed the wobbly desk. Welcome back any time!",
    },
    render: (d, url, { t }) => {
      const name = d.otherName;
      const stars = "★".repeat(d.rating ?? 0);
      if (!d.body) {
        return {
          subject: t("reviewsPublished.subjectMine", { name }),
          content: {
            preheader: "",
            heading: t("reviewsPublished.headingMine"),
            paragraphs: [t("reviewsPublished.bodyMine", { name })],
            cta: { label: t("reviewsPublished.ctaMine"), url: url("/profile") },
          },
        };
      }
      return {
        subject: t("reviewsPublished.subjectAbout", { name }),
        content: {
          preheader: `${stars} ${d.body.slice(0, 70)}`,
          heading: t("reviewsPublished.headingAbout", { name }),
          paragraphs: [t("reviewsPublished.bodyAbout")],
          quote: { text: `${stars}\n${d.body}`, by: name },
          cta: {
            label: t("reviewsPublished.ctaAbout"),
            url: url(`/account/history/${d.exchangeId}/review`),
          },
        },
      };
    },
  }),

  review_response: define<{
    recipientName: string;
    subjectName: string;
    response: string;
  }>({
    category: "reviews",
    sample: {
      recipientName: "João",
      subjectName: "Ana",
      response: "Thank you João! Your neighbourhood tips made the month.",
    },
    render: (d, url, { t }) => {
      const name = d.subjectName;
      return {
        subject: t("reviewResponse.subject", { name }),
        content: {
          preheader: d.response.slice(0, 90),
          heading: t("reviewResponse.subject", { name }),
          paragraphs: [],
          quote: { text: d.response, by: name },
          cta: { label: t("reviewResponse.cta"), url: url("/profile") },
        },
      };
    },
  }),

  // ── Account and security ───────────────────────────────────────────
  identity_decided: define<{ recipientName: string; reason: string | null }>({
    category: "security",
    sample: { recipientName: "João", reason: null },
    render: (d, url, words) => {
      const { t } = words;
      const reason = d.reason && knownTextIn(words.locale, d.reason);
      return {
        subject: t(reason ? "identity.failed" : "identity.subject"),
        content: {
          preheader: reason ?? t("identity.preheader"),
          heading: reason
            ? t("identity.failed")
            : t("identity.heading", { you: d.recipientName }),
          paragraphs: reason
            ? [reason, t("identity.retry")]
            : [t("identity.body")],
          cta: {
            label: t(reason ? "identity.ctaRetry" : "identity.cta"),
            url: url("/account/verification"),
          },
        },
      };
    },
  }),

  home_check_decided: define<{
    recipientName: string;
    listingId: string;
    home: string;
    result: "verified" | "rejected" | "revoked";
    /** Why not; written by our team, in English. */
    reason: string | null;
    /** Points for the first verified home: given now, or once it's public. */
    bonus: "given" | "when_public" | null;
    points: number;
  }>({
    category: "security",
    sample: {
      recipientName: "Ana",
      listingId: SAMPLE_ID,
      home: "Bright flat near the park",
      result: "verified",
      reason: null,
      bonus: "given",
      points: 500,
    },
    render: (d, url, { t }) => {
      const paragraphs =
        d.result === "verified"
          ? [
              t("homeCheck.body", { home: d.home }),
              ...(d.bonus === "given"
                ? [t("homeCheck.bonus", { points: d.points })]
                : []),
              ...(d.bonus === "when_public"
                ? [t("homeCheck.bonusLater", { points: d.points })]
                : []),
            ]
          : [
              t(
                d.result === "rejected"
                  ? "homeCheck.failedBody"
                  : "homeCheck.revokedBody",
                { home: d.home },
              ),
              ...(d.reason ? [d.reason] : []),
              t("homeCheck.retry"),
            ];
      const subject = t(
        d.result === "verified"
          ? "homeCheck.subject"
          : d.result === "rejected"
            ? "homeCheck.failed"
            : "homeCheck.revoked",
      );
      return {
        subject,
        content: {
          preheader: paragraphs[0]!,
          heading:
            d.result === "verified"
              ? t("homeCheck.heading", { you: d.recipientName })
              : subject,
          paragraphs,
          cta: {
            label: t(
              d.result === "verified" ? "homeCheck.cta" : "homeCheck.ctaRetry",
            ),
            url: url(
              `/homes/${d.listingId}/edit${d.result === "verified" ? "" : "/verify"}`,
            ),
          },
        },
      };
    },
  }),

  // Sent whatever the settings say: they are about what the member pays for.
  membership_ending: define<{
    recipientName: string;
    endsOn: string;
    /** The free months of one of the first homes, not a cancelled plan. */
    free: boolean;
    /** Public homes that will be hidden. */
    homes: number;
  }>({
    category: "security",
    sample: {
      recipientName: "Ana",
      endsOn: "2027-07-10",
      free: true,
      homes: 1,
    },
    render: (d, url, words) => {
      const { t } = words;
      const you = d.recipientName;
      const title = t(
        d.free ? "membershipEnding.titleFree" : "membershipEnding.title",
        { date: words.longDate(d.endsOn) },
      );
      return {
        subject: title,
        content: {
          preheader: t("membershipEnding.preheader"),
          heading: title,
          paragraphs: [
            t(
              d.free ? "membershipEnding.introFree" : "membershipEnding.intro",
              {
                you,
              },
            ),
            d.homes > 0
              ? t("membershipEnding.afterHomes", { homes: d.homes })
              : t("membershipEnding.after"),
            t(
              d.free
                ? "membershipEnding.carryOnFree"
                : "membershipEnding.carryOn",
            ),
          ],
          cta: {
            label: t(
              d.free ? "membershipEnding.ctaFree" : "membershipEnding.cta",
            ),
            url: url("/account/membership"),
          },
        },
      };
    },
  }),

  membership_ended: define<{ recipientName: string; homes: number }>({
    category: "security",
    sample: { recipientName: "Ana", homes: 1 },
    render: ({ recipientName: you, homes }, url, { t }) => ({
      subject: t("membershipEnded.subject", { homes }),
      content: {
        preheader: t("membershipEnded.preheader"),
        heading: t("membershipEnded.heading", { homes }),
        paragraphs: [
          t("membershipEnded.body", { you, homes }),
          t("membershipEnded.kept"),
          t("membershipEnded.back", { homes }),
        ],
        cta: {
          label: t("membershipEnded.cta"),
          url: url("/account/membership"),
        },
      },
    }),
  }),

  // ── Withdrawing from a purchase ────────────────────────────────────
  /** The confirmation of receipt that the law asks for, sent at once. */
  contract_withdrawn: define<WithdrawalData>({
    category: "security",
    sample: sampleWithdrawal,
    render: (d, _url, words) => {
      const { t } = words;
      return {
        subject: t("withdrawal.subject"),
        content: {
          preheader: t("withdrawal.preheader"),
          heading: t("withdrawal.subject"),
          paragraphs: [t("withdrawal.body"), ...withdrawalOutcome(d, words)],
          details: withdrawalDetails(d, words),
          footnote: t("withdrawal.footnote"),
        },
      };
    },
  }),

  /** Our team matched a statement in the member's own words. */
  withdrawal_applied: define<WithdrawalData>({
    category: "security",
    sample: { ...sampleWithdrawal, details: "Swapyx Pro, 5 January" },
    render: (d, _url, words) => {
      const { t } = words;
      return {
        subject: t("withdrawal.foundSubject"),
        content: {
          preheader: t("withdrawal.foundBody"),
          heading: t("withdrawal.foundSubject"),
          paragraphs: [
            t("withdrawal.foundBody"),
            ...withdrawalOutcome(d, words),
          ],
          details: withdrawalDetails(d, words),
          footnote: t("withdrawal.footnote"),
        },
      };
    },
  }),

  /** To whoever runs Swapyx: one that needs a person. */
  withdrawal_new: define<WithdrawalData>({
    category: "security",
    englishOnly: true,
    reason: "You get this e-mail because you run Swapyx.",
    sample: {
      ...sampleWithdrawal,
      purchase: null,
      details: "Swapyx Pro, bought last week",
    },
    render: (d, url, words) => ({
      subject: "A withdrawal from a purchase waits for you",
      content: {
        preheader: "The money has to go back within 14 days.",
        heading: "A withdrawal waits for you",
        paragraphs: [
          "Someone withdrew from a purchase in their own words. Find the purchase, so that it ends and the money goes back. The law gives us 14 days from the time below.",
        ],
        details: withdrawalDetails(d, words),
        cta: { label: "Open withdrawals", url: url("/admin/withdrawals") },
      },
    }),
  }),

  account_closing: define<{
    recipientName: string;
    closesOn: string;
    hasMembership: boolean;
  }>({
    category: "security",
    sample: {
      recipientName: "Ana",
      closesOn: "2027-02-09",
      hasMembership: true,
    },
    render: (d, url, words) => {
      const { t } = words;
      const date = words.longDate(d.closesOn);
      return {
        subject: t("closing.subject", { date }),
        content: {
          preheader: t("closing.preheader"),
          heading: t("closing.heading", { date }),
          paragraphs: [
            t("closing.body", { you: d.recipientName }),
            ...(d.hasMembership ? [t("closing.membership")] : []),
            t("closing.undo"),
          ],
          cta: { label: t("closing.cta"), url: url("/account/privacy") },
        },
      };
    },
  }),

  /** To whoever runs Swapyx, not to a member: always in English. */
  points_alarm: define<{
    points: number;
    homes: number;
    monthlyCapacity: number;
    /** Null when no home has a night to offer for points. */
    months: number | null;
    limitMonths: number;
    feePercent: number;
  }>({
    category: "security",
    englishOnly: true,
    reason: "You get this e-mail because you run Swapyx.",
    sample: {
      points: 412_000,
      homes: 24,
      monthlyCapacity: 98_000,
      months: 4.2,
      limitMonths: 3,
      feePercent: 10,
    },
    render: (d) => {
      const months = d.months === null ? null : MONTHS.format(d.months);
      return {
        subject: "Members hold more points than the homes can honour",
        content: {
          preheader: months
            ? `It would take ${months} months of offered nights.`
            : "No home has a night to offer for points.",
          heading: "Too many points for the nights on offer",
          paragraphs: [
            months
              ? `Honouring every point would take ${months} months of offered nights. The limit is ${d.limitMonths}.`
              : "Members hold points, and no public home has a night to offer for them.",
            `What to do, in this order: raise the service fee from ${d.feePercent}% to 15%, so more points disappear with every stay; then bring in more homes that take points. Members see the fee in the points terms, so those change with it.`,
            "While this lasts, you get this e-mail once a month.",
          ],
          details: [
            { label: "Points members hold", value: POINTS.format(d.points) },
            {
              label: "Points the homes can take in a month",
              value: POINTS.format(d.monthlyCapacity),
            },
            { label: "Homes that take points", value: String(d.homes) },
          ],
          footnote:
            "Each home counts for at most 6 nights a month: most calendars look emptier than they are.",
        },
      };
    },
  }),

  // ── Reports ────────────────────────────────────────────────────────
  // The first two can go to people without an account, and anyone can type
  // any address in the form: nothing they wrote is repeated to them.
  // In English until a lawyer settles the wording, like the legal pages.
  report_received: define<{ reportId: string }>({
    category: "security",
    englishOnly: true,
    reason: "You get this e-mail because this address sent Swapyx a report.",
    sample: { reportId: SAMPLE_ID },
    render: () => ({
      subject: "We got your report",
      content: {
        preheader: "A person will look at it and tell you what we decided.",
        heading: "We got your report",
        paragraphs: [
          "Thank you for telling us. A person on our team will look at it, and we'll e-mail you what we decided.",
          "We never tell the member who reported them, unless the law makes us.",
          "If someone is in danger, call the local emergency number first: 112 anywhere in the EU.",
        ],
        footnote:
          "Didn't send a report? Someone may have typed your address by mistake. You can ignore this e-mail.",
      },
    }),
  }),

  report_outcome: define<{ acted: boolean; decision: string }>({
    category: "security",
    englishOnly: true,
    reason: "You get this e-mail because this address sent Swapyx a report.",
    sample: {
      acted: false,
      decision:
        "We read the listing and the messages. The photos match the home and nobody asked for money, so we found nothing against our rules.",
    },
    render: (d) => ({
      subject: d.acted
        ? "We acted on your report"
        : "What we decided about your report",
      content: {
        preheader: d.acted
          ? "We found a breach of our rules or the law."
          : "We looked at it and didn't take action.",
        heading: d.acted
          ? "We acted on your report"
          : "We didn't take action this time",
        paragraphs: [
          ...(d.acted
            ? [
                "A person looked at what you reported and found that it breaks our rules or the law. We took measures against it. To protect everyone's privacy we don't share the details.",
              ]
            : [
                "A person looked at what you reported. Here is why:",
                d.decision,
              ]),
          `If you disagree, write to ${LEGAL_EMAIL} within 6 months and we'll look at it again. You can also turn to an out-of-court dispute settlement body certified under the EU Digital Services Act, or to the courts.`,
        ],
      },
    }),
  }),

  /** The statement of reasons that article 17 of the DSA asks for. */
  report_measure: define<{
    recipientName: string;
    measure: ReportMeasure;
    /** The home it is about, if it is about one. */
    home: string | null;
    ground: string;
    decision: string;
  }>({
    category: "security",
    englishOnly: true,
    sample: {
      recipientName: "Ana",
      measure: "home_hidden",
      home: "Bright flat with a desk",
      ground: "Community Guidelines, Be honest",
      decision:
        "The photos on this page show a different home in another city.",
    },
    render: (d) => {
      const about = d.home ? ` "${d.home}"` : "";
      const texts = {
        warning: {
          subject: "A warning about your Swapyx account",
          effect:
            "This is a warning. Nothing changes on your account now, but if it happens again we may hide your home or suspend your account.",
        },
        home_hidden: {
          subject: "We hid your home on Swapyx",
          effect: `Your home${about} is hidden from other members, everywhere, until we take this decision back. You can still edit it. Stays you agreed to go ahead.`,
        },
        account_suspended: {
          subject: "Your Swapyx account is suspended",
          effect:
            "You can't sign in, and your profile and homes are hidden, everywhere, until we take this decision back. Open requests and swaps that hadn't started are cancelled. A membership won't renew.",
        },
      }[d.measure];
      return {
        subject: texts.subject,
        content: {
          preheader: "What we decided, why, and how to challenge it.",
          heading: texts.subject,
          paragraphs: [`Hi ${d.recipientName},`, texts.effect, d.decision],
          details: [
            { label: "Rule or law", value: d.ground },
            {
              label: "How we decided",
              value: "A person decided, after a report",
            },
          ],
          footnote: `Think this is wrong? Write to ${LEGAL_EMAIL} within 6 months and tell us why: it's free, and we'll look at it again. You can also turn to an out-of-court dispute settlement body certified under the EU Digital Services Act, or to the courts.`,
        },
      };
    },
  }),

  report_lifted: define<{
    recipientName: string;
    measure: ReportMeasure;
    home: { id: string; title: string } | null;
  }>({
    category: "security",
    englishOnly: true,
    sample: {
      recipientName: "Ana",
      measure: "account_suspended",
      home: null,
    },
    render: (d, url) =>
      d.measure === "home_hidden" && d.home
        ? {
            subject: "Your home can be public again",
            content: {
              preheader: "We took back our decision to hide it.",
              heading: "Your home can be public again",
              paragraphs: [
                `Hi ${d.recipientName}, we took back our decision to hide "${d.home.title}". It's paused now: make it public whenever you want.`,
              ],
              cta: {
                label: "Open your home",
                url: url(`/homes/${d.home.id}/edit`),
              },
            },
          }
        : {
            subject: "Your Swapyx account is open again",
            content: {
              preheader: "We took back our decision to suspend it.",
              heading: "Your account is open again",
              paragraphs: [
                `Hi ${d.recipientName}, we took back our decision to suspend your account. You can sign in again, and homes that were public are public again.`,
                "Swaps and requests that were cancelled don't come back, and a membership you had won't renew by itself.",
              ],
              cta: { label: "Sign in", url: url("/sign-in") },
            },
          },
  }),

  /** To Swapyx itself. */
  report_new: define<{
    reportId: string;
    category: string;
    about: string;
    urgent: boolean;
  }>({
    category: "security",
    englishOnly: true,
    reason: "You get this e-mail because you run Swapyx.",
    sample: {
      reportId: SAMPLE_ID,
      category: "Safety risk",
      about: "João",
      urgent: true,
    },
    render: (d, url) => ({
      subject: `${d.urgent ? "Urgent: new" : "New"} report about ${d.about}`,
      content: {
        preheader: d.category,
        heading: `New report about ${d.about}`,
        paragraphs: [`${d.category}. It waits for your decision.`],
        cta: {
          label: "Open the report",
          url: url(`/admin/reports/${d.reportId}`),
        },
      },
    }),
  }),

  /** To Swapyx itself: something new waits in /admin. */
  staff_todo: define<{
    task: "home_check" | "identity_call";
    name: string;
    path: string;
  }>({
    category: "security",
    englishOnly: true,
    reason: "You get this e-mail because you run Swapyx.",
    sample: {
      task: "home_check",
      name: "João",
      path: `/admin/homes/${SAMPLE_ID}`,
    },
    render: (d, url) => {
      const isHome = d.task === "home_check";
      const subject = isHome
        ? `${d.name} wants a home verified`
        : `${d.name} asks for a video call`;
      const body = isHome
        ? "Their photos wait for you to compare them with the listing."
        : "They want to verify their identity in a call. Write to them to agree on a time.";
      return {
        subject,
        content: {
          preheader: body,
          heading: subject,
          paragraphs: [body],
          cta: {
            label: isHome ? "Look at the photos" : "Open the calls",
            url: url(d.path),
          },
        },
      };
    },
  }),

  /** For @swapyx/auth, which only knows what the e-mail is for. */
  account_email: define<
    | { kind: "sign_in_code"; code: string }
    | { kind: AccountLink; link: string }
    | { kind: "new_device"; link: string; device: string }
  >({
    category: "security",
    sensitive: true,
    sample: { kind: "sign_in_code", code: "123456" },
    render: (d, _url, { t }) => {
      if (d.kind === "sign_in_code") {
        const subject = t("account.codeSubject", { code: d.code });
        const body = t("account.codeBody", { code: d.code });
        return {
          subject,
          content: { preheader: body, heading: subject, paragraphs: [body] },
        };
      }
      if (d.kind === "new_device") {
        const subject = t("account.newDeviceSubject");
        const body = t("account.newDeviceBody", { device: d.device });
        return {
          subject,
          content: {
            preheader: body,
            heading: subject,
            paragraphs: [body],
            cta: { label: t("account.securityCta"), url: d.link },
            footnote: t("account.notYouNote"),
          },
        };
      }
      if (
        d.kind === "two_factor_enabled" ||
        d.kind === "two_factor_disabled" ||
        d.kind === "passkey_added" ||
        d.kind === "passkey_removed"
      ) {
        const text = SECURITY_CHANGES[d.kind];
        const subject = t(`account.${text}Subject`);
        const body = t(`account.${text}Body`);
        return {
          subject,
          content: {
            preheader: body,
            heading: subject,
            paragraphs: [body],
            cta: { label: t("account.securityCta"), url: d.link },
            footnote: t("account.notYouNote"),
          },
        };
      }
      const text = ACCOUNT_LINKS[d.kind];
      const subject = t(`account.${text}Subject`);
      const body = t(`account.${text}Body`);
      return {
        subject,
        content: {
          preheader: body,
          heading: subject,
          paragraphs: [body],
          cta: { label: t(`account.${text}Cta`), url: d.link },
          footnote: t(`account.${text}Note`),
        },
      };
    },
  }),
} as const;

export type TemplateId = keyof typeof templates;
export type TemplateData<T extends TemplateId> =
  (typeof templates)[T]["sample"];

export function renderTemplate<T extends TemplateId>(
  id: T,
  data: TemplateData<T>,
  url: Url,
  words: Words,
): Rendered {
  const template = templates[id] as unknown as Template<TemplateData<T>>;
  return template.render(data, url, words);
}
