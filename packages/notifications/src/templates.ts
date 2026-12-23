import type { ReportMeasure } from "@swapyx/validation";
import type { EmailContent } from "./layout";

/**
 * Every e-mail Swapyx sends, as data in and words out. Templates don't
 * read the database: dispatch.ts gathers what they need, which keeps them
 * easy to preview (each has a sample) and to test.
 *
 * English only for now; user_preferences.locale is passed in so other
 * languages can be added per template without changing the callers.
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
  render(data: D, url: Url): Rendered;
  sample: D;
};

const DATE = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(value: string): string {
  return DATE.format(new Date(`${value}T00:00:00Z`));
}

export function nights(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
}

/** "€40.70", for an amount in euro cents. */
function euros(cents: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

function stay(checkIn: string, checkOut: string): string {
  const n = nights(checkIn, checkOut);
  return `${formatDate(checkIn)} → ${formatDate(checkOut)} (${n} night${n === 1 ? "" : "s"})`;
}

function swapDetails(data: SwapData): EmailContent["details"] {
  const rows = [
    { label: "Home", value: `${data.homeTitle}, ${data.homeCity}` },
    { label: "Dates", value: stay(data.checkIn, data.checkOut) },
  ];
  if (data.kind === "points") {
    rows.push({
      label: "Points",
      value: `${data.pointsTotal.toLocaleString("en")} points`,
    });
  } else if (data.otherHomeCity && data.otherCheckIn && data.otherCheckOut) {
    rows.push({
      label: `In ${data.otherHomeCity}`,
      value: stay(data.otherCheckIn, data.otherCheckOut),
    });
    if (data.pointsTotal > 0) {
      rows.push({
        label: "Difference",
        value: `You ${data.youPay ? "pay" : "get"} ${data.pointsTotal.toLocaleString("en")} points`,
      });
    }
  }
  return rows;
}

/** "home is" or "homes are". */
const homesWord = (homes: number) => (homes === 1 ? "home is" : "homes are");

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

const POINTS = new Intl.NumberFormat("en-GB");
const MONTHS = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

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
    render: (d, url) => ({
      subject: `${d.otherName} wants to ${d.kind === "points" ? "stay at" : "swap with"} your home`,
      content: {
        preheader: `${stay(d.checkIn, d.checkOut)}. Answer within ${d.hoursToAnswer} hours.`,
        heading: `New request from ${d.otherName}`,
        paragraphs: [
          `Hi ${d.recipientName}, ${d.otherName} would like to stay at your home${
            d.kind === "points"
              ? ", paying in points"
              : " and offers theirs in return"
          }.`,
        ],
        details: swapDetails(d),
        quote: { text: d.note, by: d.otherName },
        cta: { label: "See the request", url: swapUrl(d, url) },
        footnote: `The request closes by itself if you don't answer within ${d.hoursToAnswer} hours.`,
      },
    }),
  }),

  exchange_dates_proposed: define<SwapData & { note: string | null }>({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      note: "The first week of March is hard for me. Would these dates work for you?",
    },
    render: (d, url) => ({
      // In a swap the points may have changed instead of the dates.
      subject:
        d.kind === "points"
          ? `${d.otherName} suggested other dates`
          : `${d.otherName} suggested a change to your swap`,
      content: {
        preheader: `${stay(d.checkIn, d.checkOut)}. Accept or suggest your own.`,
        heading:
          d.kind === "points"
            ? `${d.otherName} suggested other dates`
            : `${d.otherName} suggested a change`,
        paragraphs: [
          d.kind === "points"
            ? `Hi ${d.recipientName}, ${d.otherName} would like these dates instead. If they suit you, accept them and the swap is confirmed.`
            : `Hi ${d.recipientName}, ${d.otherName} would like to swap like this instead. If it suits you, accept it and the swap is confirmed.`,
        ],
        details: swapDetails(d),
        quote: d.note ? { text: d.note, by: d.otherName } : undefined,
        cta: { label: "See the offer", url: swapUrl(d, url) },
        footnote: "The request closes by itself if nobody answers in time.",
      },
    }),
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
    render: (d, url) => ({
      subject: d.needsMembership
        ? `${d.otherName} said yes. Pay for your membership to confirm`
        : `${d.otherName} said yes. Buy the missing points to confirm`,
      content: {
        preheader: `You have ${d.hoursToPay} hours. Until then the stay isn't confirmed.`,
        heading: `${d.otherName} said yes!`,
        paragraphs: [
          `Hi ${d.recipientName}, you can stay in ${d.homeCity} on these dates. ${
            d.needsMembership
              ? "Your membership still needs its first payment. Your swaps page shows what is left to do before the stay is confirmed."
              : "You don't have enough points yet, so buy the missing ones to confirm the stay."
          }`,
        ],
        details: swapDetails(d),
        cta: { label: "See what's left", url: swapUrl(d, url) },
        footnote: `If you don't within ${d.hoursToPay} hours, the request closes and you pay nothing. The dates are kept for you until then.`,
      },
    }),
  }),

  exchange_payment_returned: define<SwapData & { amount: number }>({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      kind: "points",
      pointsTotal: 847,
      amount: 4070,
    },
    render: (d, url) => ({
      subject: `Your ${euros(d.amount)} is on its way back`,
      content: {
        preheader: "The stay could no longer be confirmed.",
        heading: "We're returning your payment",
        paragraphs: [
          `Your payment for ${d.homeCity} arrived, but the stay could no longer be confirmed: the dates or the request had changed in the meantime.`,
          `We're sending all ${euros(d.amount)} back the way you paid. Banks usually take 5 to 10 days.`,
        ],
        details: swapDetails(d),
        cta: { label: "Open your swaps", url: swapUrl(d, url) },
      },
    }),
  }),

  exchange_not_paid: define<SwapData & { youWereHost: boolean }>({
    category: "swap_requests",
    sample: {
      ...sampleSwap,
      kind: "points",
      pointsTotal: 847,
      youWereHost: false,
    },
    render: (d, url) => ({
      subject: d.youWereHost
        ? `${d.otherName}'s stay wasn't confirmed`
        : `Your request for ${d.homeCity} expired`,
      content: {
        preheader: "What was left to pay wasn't paid in time.",
        heading: "The stay wasn't confirmed",
        paragraphs: [
          d.youWereHost
            ? `You said yes, but ${d.otherName} didn't pay in time, so the request closed. Your dates are free again.`
            : `${d.otherName} said yes, but what was left to pay wasn't paid in time, so the request closed. You can ask again.`,
        ],
        details: swapDetails(d),
        cta: { label: "Open your swaps", url: swapUrl(d, url) },
      },
    }),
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
    render: (d, url) => ({
      subject: d.youWereHost
        ? `Confirmed: ${d.otherName}, ${formatDate(d.checkIn)}`
        : `Confirmed: ${d.homeCity}, ${formatDate(d.checkIn)}`,
      content: {
        preheader: `${d.guestPaid ? "It's settled" : `${d.otherName} accepted`}. Addresses and contact details are now visible.`,
        heading: d.youWereHost
          ? `${d.otherName} is coming to ${d.homeCity}!`
          : `You're going to ${d.homeCity}!`,
        paragraphs: [
          `${
            d.guestPaid
              ? `${d.otherName} has done the last step for the stay you agreed to.`
              : `${d.otherName} accepted your ${d.youWereHost ? "dates" : "request"}.`
          } The dates are fixed, and you can now see each other's contact details.`,
        ],
        details: swapDetails(d),
        cta: { label: "Plan the handover", url: swapUrl(d, url) },
        footnote:
          d.pointsTotal === 0
            ? undefined
            : d.youPay
              ? `Your points are set aside now and paid to ${d.otherName} at check-in.`
              : "The points are set aside now and paid to you at check-in.",
      },
    }),
  }),

  exchange_declined: define<SwapData>({
    category: "swap_requests",
    sample: sampleSwap,
    render: (d, url) => ({
      subject: `${d.otherName} can't host you this time`,
      content: {
        preheader: "Other homes in the same place are free on your dates.",
        heading: "Not this time",
        paragraphs: [
          `${d.otherName} declined your request for ${d.homeCity}. It happens, often because plans changed.`,
          "Other homes may be free on the same dates.",
        ],
        details: swapDetails(d),
        cta: {
          label: `Homes in ${d.homeCity}`,
          url: url(
            `/explore?q=${encodeURIComponent(d.homeCity)}&checkIn=${d.checkIn}&checkOut=${d.checkOut}`,
          ),
        },
      },
    }),
  }),

  exchange_withdrawn: define<SwapData>({
    category: "swap_requests",
    sample: sampleSwap,
    render: (d, url) => ({
      subject: `${d.otherName} withdrew their request`,
      content: {
        preheader: "Your dates are free again.",
        heading: "Request withdrawn",
        paragraphs: [
          `${d.otherName} withdrew the request to stay at your home. Nothing for you to do: those dates are free again.`,
        ],
        details: swapDetails(d),
        cta: { label: "Open your swaps", url: swapUrl(d, url) },
      },
    }),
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
    render: (d, url) => {
      if (d.missedByYou && !d.youWereHost) {
        return {
          subject: `Your request for ${d.homeCity} expired`,
          content: {
            preheader: `${d.otherName}'s dates weren't answered in time.`,
            heading: "The other dates weren't answered",
            paragraphs: [
              `${d.otherName} suggested other dates for ${d.homeCity} and didn't hear back in time, so the request closed. You can ask again.`,
            ],
            details: swapDetails(d),
            cta: { label: "Open your swaps", url: swapUrl(d, url) },
          },
        };
      }
      if (!d.missedByYou && d.youWereHost) {
        return {
          subject: `${d.otherName} didn't answer your dates`,
          content: {
            preheader: "The request closed. Your calendar is free again.",
            heading: "No answer in time",
            paragraphs: [
              `${d.otherName} didn't answer the dates you suggested, so the request closed. Nothing for you to do.`,
            ],
            details: swapDetails(d),
            cta: { label: "Open your swaps", url: swapUrl(d, url) },
          },
        };
      }
      if (d.missedByYou) {
        return {
          subject: `You missed a request from ${d.otherName}`,
          content: {
            preheader: "Requests close after 72 hours without an answer.",
            heading: "A request closed without an answer",
            paragraphs: [
              `${d.otherName}'s request closed because it wasn't answered in time. Answering quickly, even with a no, helps your home rank higher.`,
            ],
            details: swapDetails(d),
            cta: { label: "Open your swaps", url: swapUrl(d, url) },
          },
        };
      }
      return {
        subject:
          d.reason === "dates_taken"
            ? `Those dates in ${d.homeCity} were taken`
            : `Your request for ${d.homeCity} expired`,
        content: {
          preheader: "Other homes may be free on the same dates.",
          heading:
            d.reason === "dates_taken"
              ? "Someone got there first"
              : "No answer in time",
          paragraphs: [
            d.reason === "dates_taken"
              ? `${d.otherName} confirmed another swap on these dates, so your request closed.`
              : `${d.otherName} didn't answer in time, so your request closed. You can ask again or try another home.`,
          ],
          details: swapDetails(d),
          cta: {
            label: `Homes in ${d.homeCity}`,
            url: url(
              `/explore?q=${encodeURIComponent(d.homeCity)}&checkIn=${d.checkIn}&checkOut=${d.checkOut}`,
            ),
          },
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
    render: (d, url) => ({
      subject: `${d.otherName} cancelled the swap`,
      content: {
        preheader: "Your dates are free again.",
        heading: "Swap cancelled",
        paragraphs: [
          `${d.otherName} cancelled your confirmed swap. We're sorry: we know plans were made around it.`,
          ...(d.pointsReturned > 0
            ? [
                `${d.pointsReturned.toLocaleString("en")} points are back in your wallet.`,
              ]
            : []),
          ...(d.moneyReturned > 0
            ? [
                `We're also returning the ${euros(d.moneyReturned)} you paid for points for this stay. Banks usually take 5 to 10 days.`,
              ]
            : []),
        ],
        details: swapDetails(d),
        quote: d.reason ? { text: d.reason, by: d.otherName } : undefined,
        cta: { label: "Find another home", url: url("/explore") },
        footnote:
          "If this leaves you without a place to stay, reply to this e-mail and we'll help.",
      },
    }),
  }),

  exchange_completed: define<SwapData & { reviewDays: number }>({
    category: "reviews",
    sample: { ...sampleSwap, reviewDays: 14 },
    render: (d, url) => ({
      subject: `How was ${d.homeCity}? Review ${d.otherName}`,
      content: {
        preheader: `You have ${d.reviewDays} days. Reviews stay hidden until you've both written.`,
        heading: "Welcome back",
        paragraphs: [
          `Your swap with ${d.otherName} is complete. A few honest lines help the next members, and ${d.otherName} won't see yours until they've written theirs.`,
        ],
        cta: {
          label: "Write your review",
          url: url(`/account/history/${d.exchangeId}/review`),
        },
        footnote: `Reviews open for ${d.reviewDays} days.`,
      },
    }),
  }),

  trip_reminder: define<
    SwapData & { daysLeft: number; role: "guest" | "host" }
  >({
    category: "trip_reminders",
    sample: { ...sampleSwap, daysLeft: 7, role: "guest" },
    render: (d, url) => {
      const when = d.daysLeft === 1 ? "tomorrow" : `in ${d.daysLeft} days`;
      return d.role === "guest"
        ? {
            subject: `${d.homeCity} ${when}: check-in details`,
            content: {
              preheader: `Your stay at ${d.otherName}'s home starts ${when}.`,
              heading: `${d.homeCity}, ${when}`,
              paragraphs: [
                `Your stay at ${d.otherName}'s home starts ${when}. Check the address and agree on how you'll get the keys.`,
              ],
              details: swapDetails(d),
              cta: { label: "Address and handover", url: swapUrl(d, url) },
            },
          }
        : {
            subject: `${d.otherName} arrives ${when}`,
            content: {
              preheader: "Time to get the home ready and plan the keys.",
              heading: `Your guest arrives ${when}`,
              paragraphs: [
                `${d.otherName} checks in at your home ${when}. A tidy home, clear house notes and an easy key handover make the best first impression.`,
              ],
              details: swapDetails(d),
              cta: { label: "Message your guest", url: swapUrl(d, url) },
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
    render: (d, url) => ({
      subject: `New message from ${d.senderName}`,
      content: {
        preheader: d.preview.slice(0, 90),
        heading: `${d.senderName} wrote to you`,
        paragraphs: d.homeCity ? [`About the swap in ${d.homeCity}.`] : [],
        quote: { text: d.preview, by: d.senderName },
        cta: {
          label: "Reply",
          url: url(`/messages/${d.conversationId}`),
        },
        footnote:
          "Reply on Swapyx: replying to this e-mail doesn't reach them.",
      },
    }),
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
    render: (d, url) => ({
      subject: `You earned ${d.amount.toLocaleString("en")} points`,
      content: {
        preheader: `The stay has begun. Your balance is ${d.balance.toLocaleString("en")} points.`,
        heading: `+${d.amount.toLocaleString("en")} points`,
        paragraphs: [
          `Your stay or swap with ${d.guestName} has begun, so the points are now yours. Spend them on a stay anywhere on Swapyx, no swap needed.`,
        ],
        details: [
          {
            label: "Balance",
            value: `${d.balance.toLocaleString("en")} points`,
          },
        ],
        cta: { label: "Open your wallet", url: url("/account/wallet") },
      },
    }),
  }),

  points_expiring: define<{
    recipientName: string;
    amount: number;
    expiresOn: string;
  }>({
    category: "points",
    sample: { recipientName: "João", amount: 500, expiresOn: "2027-03-01" },
    render: (d, url) => ({
      subject: `${d.amount.toLocaleString("en")} points expire on ${formatDate(d.expiresOn)}`,
      content: {
        preheader: "Use them for a stay before then.",
        heading: `${d.amount.toLocaleString("en")} points expire soon`,
        paragraphs: [
          `Hi ${d.recipientName}, ${d.amount.toLocaleString("en")} of your bonus points expire on ${formatDate(d.expiresOn)}. Points set aside for a confirmed stay are safe.`,
        ],
        cta: { label: "Find a home", url: url("/explore") },
      },
    }),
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
    render: (d, url) => ({
      subject: `${d.authorName} reviewed you. Write yours to read it`,
      content: {
        preheader: `Both reviews appear together once you've written yours, or in ${d.daysLeft} days.`,
        heading: `${d.authorName} wrote a review`,
        paragraphs: [
          `Reviews on Swapyx stay hidden until both of you have written, so nobody writes with the other's words in mind. Write yours and you'll both see each other's right away.`,
        ],
        cta: {
          label: "Write your review",
          url: url(`/account/history/${d.exchangeId}/review`),
        },
        footnote: `If you don't, ${d.authorName}'s review is published in ${d.daysLeft} day${d.daysLeft === 1 ? "" : "s"}.`,
      },
    }),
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
    render: (d, url) => ({
      subject: `${d.daysLeft} days left to review ${d.otherName}`,
      content: {
        preheader: "A few lines are enough.",
        heading: "Still time to write your review",
        paragraphs: [
          `Your review of ${d.otherName} (${d.homeCity}) closes in ${d.daysLeft} day${d.daysLeft === 1 ? "" : "s"}. A few honest lines are enough.`,
        ],
        cta: {
          label: "Write your review",
          url: url(`/account/history/${d.exchangeId}/review`),
        },
      },
    }),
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
    render: (d, url) => ({
      subject: d.body
        ? `${d.otherName}'s review of you is live`
        : `Your review of ${d.otherName} is live`,
      content: {
        preheader: d.body
          ? `${"★".repeat(d.rating ?? 0)} ${d.body.slice(0, 70)}`
          : "",
        heading: d.body
          ? `${d.otherName} reviewed you`
          : "Your review is published",
        paragraphs: d.body
          ? [
              "Reviews for your swap are now public. You can answer publicly, once.",
            ]
          : [
              `${d.otherName} didn't write a review in time, so yours was published on its own.`,
            ],
        quote: d.body
          ? { text: `${"★".repeat(d.rating ?? 0)}\n${d.body}`, by: d.otherName }
          : undefined,
        cta: d.body
          ? {
              label: "Read and answer",
              url: url(`/account/history/${d.exchangeId}/review`),
            }
          : { label: "See your reviews", url: url("/profile") },
      },
    }),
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
    render: (d, url) => ({
      subject: `${d.subjectName} answered your review`,
      content: {
        preheader: d.response.slice(0, 90),
        heading: `${d.subjectName} answered your review`,
        paragraphs: [],
        quote: { text: d.response, by: d.subjectName },
        cta: { label: "See it on their profile", url: url("/profile") },
      },
    }),
  }),

  // ── Account and security ───────────────────────────────────────────
  identity_decided: define<{ recipientName: string; reason: string | null }>({
    category: "security",
    sample: { recipientName: "João", reason: null },
    render: (d, url) => ({
      subject: d.reason
        ? "We couldn't verify your identity yet"
        : "Your identity is verified",
      content: {
        preheader: d.reason ?? "Your profile now shows the Verified badge.",
        heading: d.reason
          ? "We couldn't verify your identity yet"
          : `You're verified, ${d.recipientName}`,
        paragraphs: d.reason
          ? [
              d.reason,
              "You can try again, or ask for a video call with a person instead.",
            ]
          : [
              "Your profile now shows the Verified badge. It tells other members that we checked who you are.",
            ],
        cta: {
          label: d.reason ? "Try again" : "See your verification",
          url: url("/account/verification"),
        },
      },
    }),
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
    render: (d, url) => ({
      subject: `Your ${d.free ? "free months end" : "membership ends"} on ${formatDate(d.endsOn)}`,
      content: {
        preheader: "Nothing is charged. Swaps you've agreed go ahead.",
        heading: `Your ${d.free ? "free months end" : "membership ends"} on ${formatDate(d.endsOn)}`,
        paragraphs: [
          d.free
            ? `Hi ${d.recipientName}, your home was one of the first on Swapyx, and the free months that came with it are almost over. Nothing renews by itself and nothing is charged.`
            : `Hi ${d.recipientName}, you cancelled your membership, so it won't renew and nothing more is charged.`,
          `After that day ${
            d.homes > 0
              ? `your ${homesWord(d.homes)} hidden from other members, and you can't`
              : "you can't"
          } ask for or confirm new stays. Swaps that are already confirmed go ahead as agreed.`,
          d.free
            ? "To carry on without a break, start a membership before then."
            : "Changed your mind? Turn renewing back on before then.",
        ],
        cta: {
          label: d.free ? "See the membership" : "Keep your membership",
          url: url("/account/membership"),
        },
      },
    }),
  }),

  membership_ended: define<{ recipientName: string; homes: number }>({
    category: "security",
    sample: { recipientName: "Ana", homes: 1 },
    render: (d, url) => ({
      subject: `Your membership ended, and your ${homesWord(d.homes)} hidden`,
      content: {
        preheader: "Nothing is lost: it all comes back with your membership.",
        heading: `Your ${homesWord(d.homes)} hidden for now`,
        paragraphs: [
          `Hi ${d.recipientName}, your membership has ended, so other members can't find your ${d.homes === 1 ? "home" : "homes"} any more.`,
          "Swaps that are already confirmed go ahead as agreed. Photos, texts and calendar are kept.",
          `Start your membership again and your ${d.homes === 1 ? "home is" : "homes are"} public again right away.`,
        ],
        cta: {
          label: "Start your membership",
          url: url("/account/membership"),
        },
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
    render: (d, url) => ({
      subject: `Your Swapyx account closes on ${formatDate(d.closesOn)}`,
      content: {
        preheader: "You can keep it until then.",
        heading: `Your account closes on ${formatDate(d.closesOn)}`,
        paragraphs: [
          `Hi ${d.recipientName}, you asked us to close your account. Your profile and homes are hidden, and open requests and swaps that hadn't started are cancelled.`,
          ...(d.hasMembership
            ? ["Your membership won't renew, so you aren't charged again."]
            : []),
          "Changed your mind, or wasn't it you? Sign in before that day and keep your account.",
        ],
        cta: { label: "Keep my account", url: url("/account/privacy") },
      },
    }),
  }),

  /** To whoever runs Swapyx, not to a member. */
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
  report_received: define<{ reportId: string }>({
    category: "security",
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

  account_email: define<{ subject: string; text: string }>({
    category: "security",
    sensitive: true,
    sample: {
      subject: "123456 is your Swapyx code",
      text: "Your sign-in code is 123456. It works for 10 minutes. If you didn't ask for it, ignore this e-mail.",
    },
    render: (d) => {
      // Sign-in mails are written in @swapyx/auth; give them the same look
      // and turn a bare link into a button.
      const link = d.text.match(/https?:\/\/\S+/)?.[0];
      const paragraphs = d.text
        .split(/\n{2,}/)
        .map((part) => part.trim())
        .filter((part) => part && part !== link);
      return {
        subject: d.subject,
        content: {
          preheader: paragraphs[0]?.slice(0, 90) ?? d.subject,
          heading: d.subject,
          paragraphs,
          cta: link ? { label: "Continue", url: link } : undefined,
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
): Rendered {
  const template = templates[id] as unknown as Template<TemplateData<T>>;
  return template.render(data, url);
}
