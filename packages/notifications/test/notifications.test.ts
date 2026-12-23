import {
  grantPoints,
  acceptExchange,
  cancelExchange,
  closeAccount,
  completeFinishedExchanges,
  decideHomeCheck,
  decideReport,
  declineExchange,
  expireRequests,
  liftMeasure,
  markRead,
  openCase,
  proposeDates,
  processOutbox,
  requestExchange,
  respondToReview,
  revokeHomeCheck,
  sendMessage,
  startHomeCheck,
  submitHomeCheck,
  submitReport,
  submitReview,
  withdrawExchange,
} from "@swapyx/core";
import {
  billingCheckouts,
  contractWithdrawals,
  emailDeliveries,
  emailSuppressions,
  exchanges,
  homeChecks,
  listings,
  subscriptions,
  userBlocks,
  userPreferences,
  userProfiles,
  users,
} from "@swapyx/db";
import { locales } from "@swapyx/i18n";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  EMAIL_DEFAULTS,
  emailEnabled,
  handleEvent,
  memoryTransport,
  readUnsubscribeToken,
  renderTemplate,
  renderText,
  runSteps,
  scheduledJobs,
  sendExpiryReminders,
  sendMembershipReminders,
  sendNewMatches,
  sendPointsAlarm,
  sendReviewReminders,
  sendTemplate,
  sendTripReminders,
  setEmailEnabled,
  templates,
  unsubscribeToken,
  wordsIn,
  type MailContext,
  type TemplateId,
} from "../src";
import {
  createListing,
  createUser,
  day,
  db,
  NOTE,
  NOW,
} from "../../core/test/helpers";

const SECRET = "test-secret-test-secret-test-secret";
let transport: ReturnType<typeof memoryTransport>;
let ctx: MailContext;

beforeEach(() => {
  transport = memoryTransport();
  ctx = {
    db,
    transport,
    baseUrl: "https://swapyx.test",
    secret: SECRET,
    from: "Swapyx <hello@swapyx.test>",
    operatorEmail: "operator@swapyx.test",
    keepBodies: true,
  };
});

/** Delivers everything queued so far. */
async function deliver() {
  for (let i = 0; i < 20; i++) {
    const { delivered, failed } = await processOutbox(db, (event) =>
      handleEvent(ctx, event),
    );
    if (delivered + failed === 0) return;
  }
}

const to = (email: string) => transport.sent.filter((m) => m.to === email);
const subjects = (email: string) => to(email).map((m) => m.subject);

async function pair(guestPoints = 0) {
  const host = await createUser("Ana", 0);
  const guest = await createUser("Mira", guestPoints);
  const hostHome = await createListing(host.id, { city: "Lisbon" });
  return { host, guest, hostHome };
}

async function request(
  guestId: string,
  listingId: string,
  kind: "points" | "reciprocal" = "points",
  extra: Record<string, unknown> = {},
) {
  return requestExchange(db, {
    requesterId: guestId,
    hostListingId: listingId,
    kind,
    checkIn: day(30),
    checkOut: day(44),
    message: NOTE,
    now: NOW,
    ...extra,
  });
}

describe("templates", () => {
  it("all render from their samples, in HTML and text", () => {
    const url = (path: string) => `https://swapyx.test${path}`;
    for (const id of Object.keys(templates) as TemplateId[]) {
      for (const locale of locales) {
        const words = wordsIn(locale);
        const { subject, content } = renderTemplate(
          id,
          templates[id].sample as never,
          url,
          words,
        );
        const footer = { reason: "-", preferencesUrl: url("/settings") };
        const text = subject + renderText(content, footer, words);
        expect(subject.length, id).toBeGreaterThan(3);
        // A text or value that is missing shows as its key or its name.
        expect(text, `${id} ${locale}`).not.toMatch(/undefined|[{}]/);
        expect(text, `${id} ${locale}`).not.toMatch(/\b[a-z]+\.[a-z]+[A-Z]/);
      }
    }
  });

  it("are written in the member's language", async () => {
    const { host, guest, hostHome } = await pair(5000);
    await db
      .insert(userPreferences)
      .values({ userId: host.id, locale: "ro" })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { locale: "ro" },
      });
    await request(guest.id, hostHome.id);
    await deliver();
    const [mail] = to(host.email);
    expect(mail!.subject).toBe("Mira vrea să stea în casa ta");
    expect(mail!.html).toContain('<html lang="ro">');
    expect(mail!.text).toContain("14 nopți");
    expect(mail!.text).toContain("Setări e-mail: ");
  });

  it("escapes what members wrote", async () => {
    const { host, guest, hostHome } = await pair(5000);
    await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: hostHome.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: `<script>alert("hi")</script> I'd love to stay for a while!`,
      now: NOW,
    });
    await deliver();
    const [mail] = to(host.email);
    expect(mail!.html).not.toContain("<script>");
    expect(mail!.html).toContain("&lt;script&gt;");
    expect(mail!.text).toContain("<script>");
  });
});

describe("swap e-mails", () => {
  it("tells the host about a request, once, even if the event runs twice", async () => {
    const { host, guest, hostHome } = await pair(5000);
    await request(guest.id, hostHome.id);
    await deliver();
    expect(subjects(host.email)).toEqual(["Mira wants to stay at your home"]);
    const mail = to(host.email)[0]!;
    expect(mail.text).toContain(NOTE);
    expect(mail.text).toContain("14 nights");
    expect(mail.headers?.["List-Unsubscribe-Post"]).toBe(
      "List-Unsubscribe=One-Click",
    );
    expect(to(guest.email)).toEqual([]);

    // Run the same event again, as a retry after a crash would.
    const [row] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.toEmail, host.email));
    const eventId = Number(row!.dedupeKey.split(":")[1]);
    await handleEvent(ctx, {
      id: eventId,
      topic: "exchange.requested",
      payload: {
        exchangeId: (
          await db.select().from(exchanges).where(eq(exchanges.hostId, host.id))
        )[0]!.id,
      },
      attempts: 1,
    });
    expect(to(host.email)).toHaveLength(1);
  });

  it("follows the request to the end: accepted, then cancelled with points back", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await deliver();
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    await cancelExchange(db, {
      exchangeId,
      actorId: host.id,
      reason: "A family emergency, I'm so sorry.",
      today: day(0),
    });
    await deliver();
    expect(subjects(guest.email)).toEqual([
      `Confirmed: Lisbon, ${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day(30)}T00:00:00Z`))}`,
      "Ana cancelled the swap",
    ]);
    expect(to(guest.email)[1]!.text).toContain(
      "770 points are back in your wallet",
    );
    // The host acted, so the host gets neither.
    expect(subjects(host.email)).toEqual(["Mira wants to stay at your home"]);
  });

  it("asks a guest short of points to buy them, and tells both if they don't", async () => {
    const { host, guest, hostHome } = await pair(100);
    const { exchangeId } = await request(guest.id, hostHome.id, "points", {
      mayBuyPoints: true,
    });
    await deliver();
    transport.sent.length = 0;
    await acceptExchange(db, {
      exchangeId,
      memberId: host.id,
      mayBuyPoints: true,
      now: NOW,
    });
    await deliver();
    expect(subjects(guest.email)).toEqual([
      "Ana said yes. Buy the missing points to confirm",
    ]);
    expect(subjects(host.email)).toEqual([]);
    await expireRequests(db, new Date(NOW.getTime() + 25 * 3_600_000));
    await deliver();
    expect(subjects(guest.email)[1]).toBe("Your request for Lisbon expired");
    expect(subjects(host.email)).toEqual(["Mira's stay wasn't confirmed"]);
  });

  it("tells the guest how much money comes back with a cancelled stay", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    await db.insert(billingCheckouts).values({
      userId: guest.id,
      item: "booking",
      points: 200,
      amount: 1130,
      currency: "eur",
      status: "paid",
      exchangeId,
      immediateAccessAt: NOW,
    });
    await cancelExchange(db, {
      exchangeId,
      actorId: host.id,
      reason: "Plans changed",
      today: day(0),
    });
    await deliver();
    const mail = to(guest.email).at(-1)!;
    // 14 nights at 50 points, plus the fee: 770, of which 200 were bought.
    expect(mail.text).toContain("570 points are back in your wallet");
    expect(mail.text).toContain("€11.30");
  });

  it("covers declined, withdrawn and expired requests", async () => {
    const a = await pair(5000);
    const declined = await request(a.guest.id, a.hostHome.id);
    await declineExchange(db, {
      exchangeId: declined.exchangeId,
      hostId: a.host.id,
    });

    const b = await pair(5000);
    const withdrawn = await request(b.guest.id, b.hostHome.id);
    await deliver();
    await withdrawExchange(db, {
      exchangeId: withdrawn.exchangeId,
      requesterId: b.guest.id,
    });

    const c = await pair(5000);
    await request(c.guest.id, c.hostHome.id);
    await expireRequests(db, new Date(NOW.getTime() + 80 * 3_600_000));

    await deliver();
    expect(subjects(a.guest.email)).toEqual(["Ana can't host you this time"]);
    expect(subjects(b.host.email)).toEqual([
      "Mira wants to stay at your home",
      "Mira withdrew their request",
    ]);
    expect(subjects(c.guest.email)).toEqual([
      "Your request for Lisbon expired",
    ]);
    expect(subjects(c.host.email)).toContain("You missed a request from Mira");
  });

  it("tells the other member about suggested dates, then whose were accepted", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await deliver();
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      note: "I'm back home until then, sorry!",
      now: NOW,
    });
    await deliver();
    // One e-mail with the note in it, not a second one for the message.
    expect(subjects(guest.email)).toEqual(["Ana suggested other dates"]);
    expect(to(guest.email)[0]!.text).toContain("I'm back home until then");
    await acceptExchange(db, { exchangeId, memberId: guest.id, now: NOW });
    await deliver();
    expect(subjects(guest.email)).toHaveLength(1);
    expect(subjects(host.email).at(-1)).toMatch(/^Confirmed: Mira/);
  });

  it("tells the right member that suggested dates went unanswered", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      now: NOW,
    });
    await expireRequests(db, new Date(NOW.getTime() + 80 * 3_600_000));
    await deliver();
    expect(subjects(host.email)).toEqual(["Mira didn't answer your dates"]);
    expect(subjects(guest.email)).toEqual(["Your request for Lisbon expired"]);
  });

  it("doesn't mail the request if it was already answered before delivery", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await withdrawExchange(db, { exchangeId, requesterId: guest.id });
    await deliver();
    expect(subjects(host.email)).toEqual(["Mira withdrew their request"]);
  });
});

describe("who gets e-mail", () => {
  it("respects a switched-off category and the one-click unsubscribe link", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const token = unsubscribeToken(SECRET, host.id, "swap_requests");
    expect(readUnsubscribeToken(SECRET, token)).toEqual({
      userId: host.id,
      category: "swap_requests",
    });
    expect(readUnsubscribeToken("other-secret", token)).toBeNull();
    // Always a different last character: one token in 64 ends in "x" already.
    const forged = token.slice(0, -1) + (token.endsWith("x") ? "y" : "x");
    expect(readUnsubscribeToken(SECRET, forged)).toBeNull();

    await setEmailEnabled(db, host.id, "swap_requests", false);
    expect(await emailEnabled(db, host.id, "swap_requests")).toBe(false);
    expect(await emailEnabled(db, host.id, "messages")).toBe(
      EMAIL_DEFAULTS.messages,
    );

    await request(guest.id, hostHome.id);
    await deliver();
    expect(to(host.email)).toEqual([]);
    const [row] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.toEmail, host.email));
    expect(row).toMatchObject({ status: "skipped", skipReason: "turned_off" });
  });

  it("skips unverified, suspended and suppressed addresses", async () => {
    for (const change of ["unverified", "suspended", "suppressed"] as const) {
      const { host, guest, hostHome } = await pair(5000);
      if (change === "unverified") {
        await db
          .update(users)
          .set({ emailVerified: false })
          .where(eq(users.id, host.id));
      } else if (change === "suspended") {
        await db
          .update(users)
          .set({ status: "suspended" })
          .where(eq(users.id, host.id));
      } else {
        await db
          .insert(emailSuppressions)
          .values({ email: host.email, reason: "bounce" });
      }
      await request(guest.id, hostHome.id);
      await deliver();
      expect(to(host.email), change).toEqual([]);
    }
  });

  it("always sends security e-mails, without storing their body", async () => {
    const user = await createUser("Ana");
    await setEmailEnabled(db, user.id, "news", false);
    const result = await sendTemplate(ctx, {
      dedupeKey: `auth:${user.id}:1`,
      to: { email: user.email },
      template: "account_email",
      data: {
        kind: "reset_password",
        link: "https://swapyx.test/reset?token=SECRET",
      },
    });
    expect(result.status).toBe("sent");
    expect(to(user.email)[0]!.html).toContain(
      "https://swapyx.test/reset?token=SECRET",
    );
    const [row] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.dedupeKey, `auth:${user.id}:1`));
    expect(row).toMatchObject({
      status: "sent",
      textBody: null,
      htmlBody: null,
    });
  });

  it("retries after the provider fails, and sends once it's back", async () => {
    const { host, guest, hostHome } = await pair(5000);
    await request(guest.id, hostHome.id);
    transport.failNext(1);
    await processOutbox(db, (event) => handleEvent(ctx, event));
    expect(to(host.email)).toEqual([]);
    const [failed] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.toEmail, host.email));
    expect(failed!.status).toBe("failed");

    // The outbox waits before a retry; pretend that time passed.
    await db.execute(
      sql`update outbox_events set available_at = now() where processed_at is null`,
    );
    await deliver();
    expect(subjects(host.email)).toEqual(["Mira wants to stay at your home"]);
  });
});

describe("message e-mails", () => {
  it("mails the other member once per 15 minutes, and not if they already read it", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { conversationId } = await request(guest.id, hostHome.id);
    await deliver();
    transport.sent.length = 0;

    await sendMessage(db, {
      conversationId,
      senderId: host.id,
      body: "Hi Mira, March works!",
      clientId: "message-1",
    });
    await sendMessage(db, {
      conversationId,
      senderId: host.id,
      body: "Also, bring a raincoat.",
      clientId: "message-2",
    });
    await deliver();
    expect(subjects(guest.email)).toEqual(["New message from Ana"]);
    expect(to(host.email)).toEqual([]);

    // Read straight away (online): no e-mail.
    const { message } = await sendMessage(db, {
      conversationId,
      senderId: guest.id,
      body: "Perfect, thank you!",
      clientId: "message-3",
    });
    await markRead(db, {
      conversationId,
      userId: host.id,
      upToSeq: message.seq,
    });
    await deliver();
    expect(to(host.email)).toEqual([]);
  });
});

describe("after the stay", () => {
  it("asks both for reviews, tells each about the other's, and pays the host", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    await deliver();
    transport.sent.length = 0;

    await completeFinishedExchanges(db, day(45));
    await deliver();
    expect(subjects(host.email)).toEqual([
      "You earned 700 points",
      "How was Lisbon? Review Mira",
    ]);
    expect(subjects(guest.email)).toEqual(["How was Lisbon? Review Ana"]);
    expect(to(host.email)[0]!.text).toContain("Balance: 700 points");

    transport.sent.length = 0;
    await submitReview(db, {
      exchangeId,
      authorId: guest.id,
      rating: 5,
      body: "Lovely home, the desk by the window was perfect for calls.",
    });
    await deliver();
    expect(subjects(host.email)).toEqual([
      "Mira reviewed you. Write yours to read it",
    ]);

    const { reviewId } = await submitReview(db, {
      exchangeId,
      authorId: host.id,
      rating: 4,
      body: "Easy guest, left the flat tidy and watered the plants.",
    });
    await deliver();
    expect(subjects(host.email).at(-1)).toBe("Mira's review of you is live");
    expect(subjects(guest.email).at(-1)).toBe("Ana's review of you is live");
    expect(to(guest.email).at(-1)!.text).toContain("★★★★");

    await respondToReview(db, {
      reviewId,
      subjectId: guest.id,
      body: "Thanks Ana!",
    });
    await deliver();
    expect(subjects(host.email).at(-1)).toBe("Mira answered your review");
  });
});

describe("scheduled e-mails", () => {
  it("reminds guest and host 7 days and 1 day before check-in, once each", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    await deliver();
    transport.sent.length = 0;

    expect(await sendTripReminders(ctx, day(23))).toBe(2);
    expect(await sendTripReminders(ctx, day(23))).toBe(0);
    expect(subjects(guest.email)).toEqual([
      "Lisbon in 7 days: check-in details",
    ]);
    expect(subjects(host.email)).toEqual(["Mira arrives in 7 days"]);
    expect(await sendTripReminders(ctx, day(29))).toBe(2);
    expect(subjects(guest.email).at(-1)).toBe(
      "Lisbon tomorrow: check-in details",
    );
  });

  it("reminds whoever hasn't reviewed, in the last 3 days", async () => {
    const { host, guest, hostHome } = await pair(5000);
    const { exchangeId } = await request(guest.id, hostHome.id);
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    const completedAt = new Date("2027-03-01T10:00:00Z");
    await db
      .update(exchanges)
      .set({ status: "completed", completedAt })
      .where(eq(exchanges.id, exchangeId));
    await submitReview(db, {
      exchangeId,
      authorId: host.id,
      rating: 5,
      body: "Easy guest, left the flat tidy and watered the plants.",
      now: new Date("2027-03-02T10:00:00Z"),
    });

    expect(
      await sendReviewReminders(ctx, new Date("2027-03-05T10:00:00Z")),
    ).toBe(0);
    expect(
      await sendReviewReminders(ctx, new Date("2027-03-12T12:00:00Z")),
    ).toBe(1);
    expect(
      await sendReviewReminders(ctx, new Date("2027-03-13T12:00:00Z")),
    ).toBe(0);
    expect(subjects(guest.email)).toEqual(["3 days left to review Ana"]);
    expect(to(host.email)).toEqual([]);
  });

  it("warns once, 30 days before bonus points expire", async () => {
    const member = await createUser("Ana");
    await grantPoints(db, {
      userId: member.id,
      kind: "membership_bonus",
      amount: 500,
      description: "Bonus",
      idempotencyKey: `bonus:${member.id}`,
      expiresAt: new Date("2029-06-30T10:00:00Z"),
    });
    await sendExpiryReminders(ctx, new Date("2029-05-20T10:00:00Z"));
    expect(to(member.email)).toEqual([]);
    await sendExpiryReminders(ctx, new Date("2029-05-31T10:00:00Z"));
    await sendExpiryReminders(ctx, new Date("2029-06-10T10:00:00Z"));
    expect(subjects(member.email)).toEqual([
      "500 points expire on 30 June 2029",
    ]);
  });

  it("reminds twice before free months end, and says when homes are hidden", async () => {
    const owner = await createUser("Ana");
    await createListing(owner.id);
    // Off in the settings doesn't matter: it's about their membership.
    await setEmailEnabled(db, owner.id, "news", false);
    await db.insert(subscriptions).values({
      userId: owner.id,
      freeUntil: new Date("2031-06-30T10:00:00Z"),
    });
    for (const now of ["06-10", "06-17", "06-18", "06-28", "06-29"]) {
      await sendMembershipReminders(ctx, new Date(`2031-${now}T10:00:00Z`));
    }
    const reminder = "Your free months end on 30 June 2031";
    expect(subjects(owner.email)).toEqual([reminder, reminder]);
    expect(to(owner.email)[0]!.text).toContain("your home is hidden");

    const after = new Date("2031-06-30T10:01:00Z");
    await runSteps(scheduledJobs(ctx, after, true));
    await runSteps(scheduledJobs(ctx, after, true));
    expect(subjects(owner.email).slice(2)).toEqual([
      "Your membership ended, and your home is hidden",
    ]);
  });

  it("sends one reminder for a plan cancelled in its last days", async () => {
    const member = await createUser("Mira");
    await db.insert(subscriptions).values({
      userId: member.id,
      plan: "pro",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date("2031-09-30T10:00:00Z"),
    });
    await sendMembershipReminders(ctx, new Date("2031-09-28T10:00:00Z"));
    await sendMembershipReminders(ctx, new Date("2031-09-29T10:00:00Z"));
    expect(subjects(member.email)).toEqual([
      "Your membership ends on 30 September 2031",
    ]);
    expect(to(member.email)[0]!.text).not.toContain("hidden");
  });

  it("confirms by e-mail that an account is closing", async () => {
    const member = await createUser("Greta");
    await closeAccount(db, { userId: member.id, now: NOW });
    await deliver();
    expect(subjects(member.email)).toEqual([
      "Your Swapyx account closes on 9 February 2027",
    ]);
  });

  it("warns the operator about too many points, once a month", async () => {
    // Far more than the homes of the other tests can take.
    const member = await createUser("Mira", 500_000_000);
    const operator = "operator@swapyx.test";

    transport.failNext();
    await expect(sendPointsAlarm(ctx, NOW)).rejects.toThrow("unavailable");
    expect(await sendPointsAlarm(ctx, NOW)).toBe(1);
    expect(await sendPointsAlarm(ctx, NOW)).toBe(0);
    expect(subjects(operator)).toEqual([
      "Members hold more points than the homes can honour",
    ]);
    expect(to(operator)[0]!.text).toContain("because you run Swapyx");
    expect(await sendPointsAlarm(ctx, new Date("2027-02-01T10:00:00Z"))).toBe(
      1,
    );

    // Back within the limit: nothing more is sent.
    await db
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, member.id));
    expect(await sendPointsAlarm(ctx, new Date("2027-03-01T10:00:00Z"))).toBe(
      0,
    );
    expect(to(operator)).toHaveLength(2);
  });

  it("tells each side of a report only what is theirs to know", async () => {
    const staff = await createUser("Team");
    await db.update(users).set({ isStaff: true }).where(eq(users.id, staff.id));
    const host = await createUser("Vlad");
    const home = await createListing(host.id, { title: "Room by the river" });
    const reporter = `${host.id}@reporter.test`;
    const file = () =>
      submitReport(db, {
        category: "safety_risk",
        explanation: "He told me he knows where I live.",
        reporterName: "Dana Secret",
        reporterEmail: reporter,
        goodFaith: true,
        targetUrl: `https://swapyx.test/homes/${home.id}`,
        targetPath: `/homes/${home.id}`,
      });
    const decision = "On 9 January you wrote threats to another member.";
    const { id } = await file();
    await deliver();
    expect(subjects(reporter)).toEqual(["We got your report"]);
    expect(subjects("operator@swapyx.test")).toContain(
      "Urgent: new report about Vlad",
    );

    await decideReport(db, {
      reportId: id,
      staffId: staff.id,
      measure: "account_suspended",
      decision,
      ground: "Community Guidelines, Safety first",
    });
    await deliver();
    // Goes out although the account is suspended.
    expect(subjects(host.email)).toEqual(["Your Swapyx account is suspended"]);
    const statement = to(host.email)[0]!.text;
    expect(statement).toContain(decision);
    expect(statement).toContain("Community Guidelines, Safety first");
    expect(statement).toContain("legal@swapyx.com");
    expect(statement).not.toContain("Dana");
    const answer = to(reporter)[1]!;
    expect(answer.subject).toBe("We acted on your report");
    expect(answer.text).not.toContain(decision);
    expect(answer.text).not.toContain("suspend");

    await liftMeasure(db, { reportId: id, staffId: staff.id });
    const second = await file();
    await decideReport(db, {
      reportId: second.id,
      staffId: staff.id,
      measure: null,
      decision: "We read the messages and found no threat in them.",
    });
    await deliver();
    expect(subjects(host.email)).toEqual([
      "Your Swapyx account is suspended",
      "Your Swapyx account is open again",
    ]);
    expect(to(reporter).at(-1)!.text).toContain("found no threat");
  });

  it("tells us about a home to verify, then its owner what we decided", async () => {
    const staff = await createUser("Team");
    await db.update(users).set({ isStaff: true }).where(eq(users.id, staff.id));
    const owner = await createUser("Lena");
    const home = await createListing(owner.id, { title: "Flat with a view" });
    const send = async () => {
      const of = { ownerId: owner.id, listingId: home.id };
      await startHomeCheck(db, of);
      const image = Buffer.from("photo");
      await submitHomeCheck(db, {
        ...of,
        photos: { inside: image, door: image },
        position: null,
      });
      const [check] = await db
        .select({ id: homeChecks.id })
        .from(homeChecks)
        .where(
          sql`${homeChecks.listingId} = ${home.id} and ${homeChecks.status} = 'submitted'`,
        );
      return check!.id;
    };

    const first = await send();
    await deliver();
    const asked = to("operator@swapyx.test").at(-1)!;
    expect(asked.subject).toBe("Lena wants a home verified");
    expect(asked.text).toContain(`https://swapyx.test/admin/homes/${first}`);

    await decideHomeCheck(db, {
      checkId: first,
      staffId: staff.id,
      passed: false,
      reason: "We can't read the code in the photo of the door.",
    });
    await deliver();
    const no = to(owner.email).at(-1)!;
    expect(no.text).toContain("We can't read the code");
    expect(no.text).toContain(`/homes/${home.id}/edit/verify`);

    await decideHomeCheck(db, {
      checkId: await send(),
      staffId: staff.id,
      passed: true,
    });
    await deliver();
    expect(to(owner.email).at(-1)!.text).toContain("500 bonus points");

    await revokeHomeCheck(db, {
      listingId: home.id,
      staffId: staff.id,
      reason: "The home is no longer at this address.",
    });
    await deliver();
    const emails = to(owner.email);
    expect(emails).toHaveLength(3);
    expect(emails[2]!.text).toContain("no longer at this address");
  });

  it("doesn't write to the team member who opened a case", async () => {
    const staff = await createUser("Team");
    await db.update(users).set({ isStaff: true }).where(eq(users.id, staff.id));
    const member = await createUser("Vlad");
    const reportId = await openCase(db, {
      staffId: staff.id,
      memberId: member.id,
      listingId: null,
      category: "scam_or_fraud",
      explanation: "The same photos are on another website.",
      targetUrl: `https://swapyx.test/admin/members/${member.id}`,
    });
    await decideReport(db, {
      reportId,
      staffId: staff.id,
      measure: "warning",
      decision: "Your photos are of a home that isn't yours.",
      ground: "Community Guidelines, Be honest",
    });
    await deliver();
    expect(subjects(member.email)).toHaveLength(1);
    expect(to(staff.email)).toHaveLength(0);
  });

  it("runs every job in one call", async () => {
    const { report, broken } = await runSteps(scheduledJobs(ctx, new Date()));
    expect(broken).toEqual([]);
    expect(Object.keys(report)).toEqual([
      "expired",
      "completed",
      "homesRepriced",
      "pointsExpired",
      "homesMatched",
      "reviewsPublished",
      "outboxDelivered",
      "outboxFailed",
      "tripReminders",
      "reviewReminders",
      "expiryReminders",
      "membershipReminders",
      "newMatches",
      "pointsAlarm",
      "pruned",
    ]);
    const pending = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from outbox_events where processed_at is null and attempts < 8`,
    );
    expect(pending.rows[0]!.n).toBe(0);
  });

  it("goes on with the other jobs when one breaks", async () => {
    const result = await runSteps({
      first: async () => 1,
      bad: async () => {
        throw new Error("Broken on purpose");
      },
      last: async () => 2,
    });
    expect(result).toEqual({ report: { first: 1, last: 2 }, broken: ["bad"] });
  });
});

describe("new matches", () => {
  const hours = (count: number) => new Date(Date.now() - count * 3_600_000);

  /** A member who wants to go somewhere, with a home of their own or not. */
  async function member(
    name: string,
    wants: string[],
    home?: { city: string; publishedAt: Date },
  ) {
    const user = await createUser(name);
    await db
      .update(userProfiles)
      .set({ wantsToVisit: wants })
      .where(eq(userProfiles.userId, user.id));
    if (!home) return { ...user, homeId: "" };
    const listing = await createListing(user.id, { city: home.city });
    await db
      .update(listings)
      .set({ publishedAt: home.publishedAt })
      .where(eq(listings.id, listing.id));
    return { ...user, homeId: listing.id };
  }

  it("tells a member about new homes in both directions, best first", async () => {
    const old = hours(24 * 60);
    const ana = await member("Ana", ["Zürich"], {
      city: "Mostar",
      publishedAt: old,
    });
    const wanted = await member("Beat", [], {
      city: "Zurich",
      publishedAt: hours(1),
    });
    const both = await member("Carla", ["mostar"], {
      city: "Zürich",
      publishedAt: hours(5),
    });
    // Too old, and not about Ana at all.
    await member("Dora", [], { city: "Zürich", publishedAt: old });
    const other = await member("Egon", ["Oslo"], {
      city: "Tartu",
      publishedAt: hours(2),
    });

    await sendNewMatches(ctx);
    const [mail, ...more] = to(ana.email);
    expect(more).toEqual([]);
    expect(mail!.subject).toBe("2 new homes for you, starting with Zürich");
    const text = mail!.text!;
    expect(text.indexOf(both.homeId)).toBeGreaterThan(0);
    expect(text.indexOf(both.homeId)).toBeLessThan(text.indexOf(wanted.homeId));
    expect(text).not.toContain(other.homeId);
    expect(mail!.html).toContain(`/homes/${both.homeId}"`);
    // Carla's home is new, Ana's isn't: there is nothing to tell Carla.
    expect(to(both.email)).toEqual([]);
  });

  it("writes at most once a week, about homes it hasn't told of", async () => {
    const ana = await member("Ana", ["Bergen"]);
    await member("Bo", [], { city: "Bergen", publishedAt: hours(3) });
    await sendNewMatches(ctx);
    await member("Kim", [], { city: "Bergen", publishedAt: new Date() });
    await sendNewMatches(ctx, new Date(Date.now() + 24 * 3_600_000));
    expect(to(ana.email)).toHaveLength(1);

    // The first e-mail was in fact eight days ago.
    await db
      .update(emailDeliveries)
      .set({ createdAt: hours(1) })
      .where(eq(emailDeliveries.userId, ana.id));
    await sendNewMatches(ctx, new Date(Date.now() + 8 * 24 * 3_600_000));
    expect(to(ana.email)).toHaveLength(2);
    expect(to(ana.email)[1]!.text).toContain("Kim");
    expect(to(ana.email)[1]!.text).not.toContain("Bo");
  });

  it("leaves out blocked members and those who turned it off", async () => {
    const off = await member("Olga", ["Ghent"]);
    const blocked = await member("Pia", ["Ghent"]);
    const host = await member("Rik", [], {
      city: "Ghent",
      publishedAt: hours(1),
    });
    await setEmailEnabled(db, off.id, "matches", false);
    await db
      .insert(userBlocks)
      .values({ blockerId: host.id, blockedId: blocked.id });
    await sendNewMatches(ctx);
    expect(to(off.email)).toEqual([]);
    expect(to(blocked.email)).toEqual([]);
    expect(to(host.email)).toEqual([]);
  });
});

describe("withdrawing from a purchase", () => {
  const submittedAt = new Date("2027-01-12T12:05:09Z");

  it("confirms what was sent and when, in the member's language", async () => {
    const user = await createUser("Ana");
    const [checkout] = await db
      .insert(billingCheckouts)
      .values({
        userId: user.id,
        item: "pro_monthly",
        status: "paid",
        amount: 900,
        currency: "eur",
        immediateAccessAt: new Date(),
        paidAt: new Date("2027-01-05T10:00:00Z"),
      })
      .returning();
    const email = `${user.id}@elsewhere.example`;
    const [withdrawal] = await db
      .insert(contractWithdrawals)
      .values({
        userId: user.id,
        checkoutId: checkout!.id,
        name: "Ana Pop",
        email,
        locale: "ro",
        refundAmount: 720,
        stripeInvoiceId: "in_1",
        submittedAt,
      })
      .returning();
    await handleEvent(ctx, {
      id: 990_001,
      topic: "contract.withdrawn",
      payload: { withdrawalId: withdrawal!.id },
      attempts: 0,
    });
    const sent = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.toEmail, email));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe("Am primit retragerea ta din contract");
    for (const part of [
      "Ana Pop",
      "Swapyx Pro, abonament lunar",
      "5 ianuarie 2027",
      "12 ianuarie 2027",
      "14:05:09",
      email,
    ]) {
      expect(sent[0]!.textBody).toContain(part);
    }
    expect(sent[0]!.textBody).toMatch(/7,20/);
  });

  it("tells our team about one in the member's own words", async () => {
    const email = `someone-${Date.now()}@elsewhere.example`;
    const [withdrawal] = await db
      .insert(contractWithdrawals)
      .values({
        name: "Someone",
        email,
        locale: "en",
        details: "Swapyx Pro, last week",
        submittedAt,
      })
      .returning();
    await handleEvent(ctx, {
      id: 990_002,
      topic: "contract.withdrawn",
      payload: { withdrawalId: withdrawal!.id },
      attempts: 0,
    });
    const sent = await db
      .select()
      .from(emailDeliveries)
      .where(sql`${emailDeliveries.dedupeKey} like 'outbox:990002:%'`);
    expect(sent.map(({ template }) => template).sort()).toEqual([
      "contract_withdrawn",
      "withdrawal_new",
    ]);
    for (const { textBody } of sent) {
      expect(textBody).toContain("Swapyx Pro, last week");
    }
  });
});
