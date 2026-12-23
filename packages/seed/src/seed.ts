/**
 * Fills a LOCAL database with believable test members, homes and swaps,
 * covering every state the app has to show. Run with `pnpm db:seed`.
 *
 * It wipes the database first, so it refuses to run against anything but
 * localhost unless given --allow-remote. Everything goes through the same
 * core functions the app uses (requests, acceptances, points, reviews), so
 * the data obeys every rule the app enforces; only timestamps are moved
 * into the past afterwards, so the history looks lived in.
 *
 * Every member signs in with the password below. See README.md for who is
 * who and which scenario each one shows.
 */
import {
  acceptExchange,
  auditPoints,
  blockDates,
  blockMember,
  cancelExchange,
  completeFinishedExchanges,
  decideHomeCheck,
  declineExchange,
  expireRequests,
  grantPoints,
  markRead,
  proposeDates,
  publishDueReviews,
  recordAcceptance,
  requestExchange,
  respondToReview,
  sendMessage,
  startHomeCheck,
  stayPoints,
  submitHomeCheck,
  submitReport,
  submitReview,
  toDateString,
  withdrawExchange,
} from "@swapyx/core";
import {
  accounts,
  dataRequests,
  homeChecks,
  identityVerifications,
  listingPhotos,
  listings,
  notificationPreferences,
  pointsAccounts,
  schema,
  securityEvents,
  subscriptions,
  userPreferences,
  userPrivate,
  userProfiles,
  users,
} from "@swapyx/db";
import {
  nightPoints,
  PRICING_VERSION,
  TERMS_VERSION,
  type ReportCategory,
} from "@swapyx/validation";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import homePhotos from "./home-photos.json";
import { PLACES, type Place } from "./places";

export const PASSWORD = "Swapyx-test-2027";

// ── Setup ───────────────────────────────────────────────────────────────

const envFile = path.resolve(
  import.meta.dirname,
  "../../../apps/web/.env.local",
);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const args = new Set(process.argv.slice(2));
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (apps/web/.env.local).");
  process.exit(1);
}
const host = new URL(url).hostname;
if (
  !["localhost", "127.0.0.1", "::1"].includes(host) &&
  !args.has("--allow-remote")
) {
  console.error(
    `Refusing to wipe ${host}: the seed only runs on a local database.\n` +
      "Pass --allow-remote if you really mean a remote one (never production).",
  );
  process.exit(1);
}

const pool = new Pool({ connectionString: url, max: 4 });
const db = drizzle(pool, { schema });

const DAY = 86_400_000;
const NOW = new Date();
const TODAY = toDateString(NOW);
/** YYYY-MM-DD, `n` days from today (negative: in the past). */
const d = (n: number) =>
  toDateString(new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * DAY));
/** A moment `n` days from now, at a given hour UTC. */
const at = (n: number, hour = 10) =>
  new Date(Date.parse(`${d(n)}T00:00:00Z`) + hour * 3_600_000);

/** Deterministic randomness, so every seed gives the same data. */
let state = 20_271_224;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: readonly T[]) =>
  items[Math.floor(random() * items.length)]!;
const between = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
function sample<T>(items: readonly T[], count: number): T[] {
  const copy = [...items];
  const out: T[] = [];
  while (out.length < count && copy.length) {
    out.push(copy.splice(Math.floor(random() * copy.length), 1)[0]!);
  }
  return out;
}

// ── Members ─────────────────────────────────────────────────────────────

type MemberSpec = {
  key: string;
  email: string;
  name: string;
  legalName?: string;
  emailVerified?: boolean;
  status?: "active" | "suspended" | "pending_deletion";
  joinedDaysAgo: number;
  bio?: string;
  work?: string;
  languages?: string[];
  wantsToVisit?: string[];
  phone?: string;
  verification?: "verified" | "pending" | "rejected";
  plan?: {
    plan: "free" | "pro";
    status: "active" | "trialing" | "past_due" | "canceled";
  };
  /** Points beyond the welcome bonus, as a purchase. */
  boughtPoints?: number;
  welcome?: boolean;
  locale?: string;
};

type Member = { id: string; email: string; name: string; spec: MemberSpec };
const members = new Map<string, Member>();
let passwordHash = "";

async function createMember(spec: MemberSpec): Promise<Member> {
  const joined = at(-spec.joinedDaysAgo, 9);
  const [user] = await db
    .insert(users)
    .values({
      email: spec.email,
      emailVerified: spec.emailVerified ?? true,
      name: spec.legalName ?? spec.name,
      status: spec.status ?? "active",
      deleteAfter: spec.status === "pending_deletion" ? at(25) : null,
      createdAt: joined,
      updatedAt: joined,
    })
    .returning();
  const id = user!.id;
  await db.insert(accounts).values({
    userId: id,
    providerId: "credential",
    accountId: id,
    password: passwordHash,
    createdAt: joined,
    updatedAt: joined,
  });
  await db.insert(userProfiles).values({
    userId: id,
    displayName: spec.name,
    bio: spec.bio ?? null,
    work: spec.work ?? null,
    languages: spec.languages ?? [],
    wantsToVisit: spec.wantsToVisit ?? [],
  });
  await db.insert(pointsAccounts).values({ userId: id });
  await db.insert(userPreferences).values({
    userId: id,
    locale: spec.locale ?? "en",
  });
  if (spec.emailVerified ?? true) {
    await recordAcceptance(db, {
      userId: id,
      document: "terms",
      version: TERMS_VERSION,
      expressClauses: true,
    });
  }
  if (spec.phone || spec.legalName) {
    await db.insert(userPrivate).values({
      userId: id,
      legalName: spec.legalName ?? null,
      phone: spec.phone ?? null,
      phoneVerified: Boolean(spec.phone),
    });
  }
  if (spec.verification) {
    const asked = at(
      spec.verification === "pending" ? -2 : 1 - spec.joinedDaysAgo,
    );
    await db.insert(identityVerifications).values({
      userId: id,
      kind: "identity",
      status: spec.verification,
      // By hand is how the team's video calls are kept.
      provider: spec.verification === "pending" ? "swapyx" : "seed",
      method: spec.verification === "pending" ? "video_call" : null,
      providerRef: `seed-${spec.key}`,
      failureReason:
        spec.verification === "rejected"
          ? "The photo of the document was blurry."
          : null,
      submittedAt: asked,
      verifiedAt:
        spec.verification === "verified" ? at(-spec.joinedDaysAgo + 2) : null,
      createdAt: asked,
    });
  }
  if (spec.plan) {
    await db.insert(subscriptions).values({
      userId: id,
      plan: spec.plan.plan,
      status: spec.plan.status,
      currentPeriodEnd: spec.plan.plan === "pro" ? at(24) : null,
    });
  }
  if (spec.welcome !== false && (spec.emailVerified ?? true)) {
    await grantPoints(db, {
      userId: id,
      kind: "welcome_bonus",
      amount: 500,
      description: "Welcome to Swapyx",
      idempotencyKey: `seed:welcome:${id}`,
    });
  }
  if (spec.boughtPoints) {
    await grantPoints(db, {
      userId: id,
      kind: "purchase",
      amount: spec.boughtPoints,
      description: `Bought ${spec.boughtPoints} points`,
      idempotencyKey: `seed:purchase:${id}`,
    });
  }
  const member = { id, email: spec.email, name: spec.name, spec };
  members.set(spec.key, member);
  return member;
}

const m = (key: string) => {
  const member = members.get(key);
  if (!member) throw new Error(`No member ${key}`);
  return member;
};

// ── Homes ───────────────────────────────────────────────────────────────

type HomeSpec = {
  key: string;
  owner: string;
  place: keyof typeof PLACES;
  area?: number;
  status?: "draft" | "published" | "paused" | "archived";
  title: string;
  description: string;
  homeType: "apartment" | "house" | "studio";
  bedrooms: number;
  beds?: number;
  sleeps: number;
  sizeM2?: number;
  wifiMbps?: number | null;
  workspaceNote?: string;
  hasWorkspace?: boolean;
  hasOfficeWithDoor?: boolean;
  amenities?: string[];
  houseRules?: string[];
  acceptsSwaps?: boolean;
  acceptsPoints?: boolean;
  minNights?: number;
  maxNights?: number;
  publishedDaysAgo?: number;
};

const homes = new Map<
  string,
  { id: string; spec: HomeSpec; place: Place; pointsPerNight: number }
>();
const STREETS = [
  "Main Street",
  "Garden Lane",
  "River Road",
  "Old Market",
  "Hill Street",
  "Station Road",
];

async function createHome(spec: HomeSpec) {
  const place = PLACES[spec.place]!;
  const [areaName, lat, lng] = place.areas[spec.area ?? 0] ?? place.areas[0]!;
  // Spread homes a little around the neighbourhood centre (±600 m).
  const jitter = () => (random() - 0.5) * 0.011;
  const status = spec.status ?? "published";
  const created = at(-(spec.publishedDaysAgo ?? 200) - 2, 12);
  const { perNight: pointsPerNight } = nightPoints({
    homeType: spec.homeType,
    bedrooms: spec.bedrooms,
    city: place.city,
    countryCode: place.countryCode,
    hasOfficeWithDoor: spec.hasOfficeWithDoor ?? false,
    amenities: spec.amenities ?? [],
  });
  const [row] = await db
    .insert(listings)
    .values({
      ownerId: m(spec.owner).id,
      status,
      title: spec.title,
      description: spec.description,
      homeType: spec.homeType,
      city: place.city,
      countryCode: place.countryCode,
      neighborhood: areaName,
      latitude: Math.round((lat + jitter()) * 1e5),
      longitude: Math.round((lng + jitter()) * 1e5),
      streetAddress: `${pick(STREETS)} ${between(2, 140)}, ${between(1, 6)}${pick(["A", "B", "", ""])}`,
      timeZone: place.timeZone,
      bedrooms: spec.bedrooms,
      beds: spec.beds ?? Math.max(1, spec.bedrooms),
      sleeps: spec.sleeps,
      sizeM2: spec.sizeM2 ?? null,
      wifiMbps: spec.wifiMbps === undefined ? null : spec.wifiMbps,
      wifiTestedAt: spec.wifiMbps ? at(-between(2, 40)) : null,
      workspaceNote: spec.workspaceNote ?? null,
      hasWorkspace: spec.hasWorkspace ?? false,
      hasOfficeWithDoor: spec.hasOfficeWithDoor ?? false,
      amenities: spec.amenities ?? [],
      houseRules: spec.houseRules ?? [],
      acceptsSwaps: spec.acceptsSwaps ?? true,
      acceptsPoints: spec.acceptsPoints ?? true,
      pointsPerNight,
      pointsFormula: PRICING_VERSION,
      minNights: spec.minNights ?? 7,
      maxNights: spec.maxNights ?? 90,
      publishedAt:
        status === "draft" ? null : at(-(spec.publishedDaysAgo ?? 200), 12),
      createdAt: created,
      updatedAt: created,
    })
    .returning({ id: listings.id });
  homes.set(spec.key, { id: row!.id, spec, place, pointsPerNight });
  return row!.id;
}
const h = (key: string) => {
  const home = homes.get(key);
  if (!home) throw new Error(`No home ${key}`);
  return home.id;
};

// ── Swaps ───────────────────────────────────────────────────────────────

const NOTES = [
  "Hi! I work remotely as a designer and I'm looking for a calm place with a good desk for a few weeks. Your home looks perfect.",
  "Hello! We're a couple, both on European hours, quiet and tidy. We'd love to spend this month in your city.",
  "Hi there, I'd love to swap! I'm a developer, I'll take good care of the plants and leave everything as I found it.",
  "Hey! Your workspace is exactly what I need for a project sprint. Happy to share tips about my neighbourhood too.",
];

type Plan = {
  guest: string;
  host: string;
  home: string;
  /** Reciprocal: the guest's home, where the host stays. */
  guestHome?: string;
  checkIn: number;
  nights: number;
  /** The host's own dates in a reciprocal swap; default the same. */
  hostCheckIn?: number;
  hostNights?: number;
  /** Days before check-in the request was sent. */
  leadDays?: number;
  note?: string;
  /** Reciprocal: whoever gets the better stay pays the difference. */
  settle?: boolean;
};

type Made = {
  id: string;
  conversationId: string;
  plan: Plan;
  requestedAt: Date;
};
const backdates: { made: Made; decidedAt: Date | null }[] = [];

async function request(plan: Plan): Promise<Made> {
  const requestedAt = at(
    plan.checkIn - (plan.leadDays ?? 25),
    8 + between(0, 10),
  );
  const reciprocal = Boolean(plan.guestHome);
  const { exchangeId, conversationId } = await requestExchange(db, {
    requesterId: m(plan.guest).id,
    hostListingId: h(plan.home),
    kind: reciprocal ? "reciprocal" : "points",
    checkIn: d(plan.checkIn),
    checkOut: d(plan.checkIn + plan.nights),
    ...(reciprocal
      ? {
          requesterListingId: h(plan.guestHome!),
          hostCheckIn: d(plan.hostCheckIn ?? plan.checkIn),
          hostCheckOut: d(
            (plan.hostCheckIn ?? plan.checkIn) +
              (plan.hostNights ?? plan.nights),
          ),
          settleDifference: plan.settle ?? false,
          mayBuyPoints: plan.settle,
        }
      : {}),
    message: plan.note ?? pick(NOTES),
    // Never in the future: requests made "today" are made now.
    now: requestedAt > NOW ? NOW : requestedAt,
  });
  return {
    id: exchangeId,
    conversationId,
    plan,
    requestedAt: requestedAt > NOW ? NOW : requestedAt,
  };
}

async function confirm(made: Made, after = 1) {
  const decidedAt = new Date(
    Math.min(made.requestedAt.getTime() + after * DAY * 0.6, NOW.getTime()),
  );
  await acceptExchange(db, {
    exchangeId: made.id,
    memberId: m(made.plan.host).id,
    now: decidedAt,
  });
  backdates.push({ made, decidedAt });
  return made;
}

async function chat(
  made: Made,
  lines: [who: "guest" | "host", text: string][],
) {
  let last = 0;
  for (const [index, [who, body]] of lines.entries()) {
    const { message } = await sendMessage(db, {
      conversationId: made.conversationId,
      senderId: m(who === "guest" ? made.plan.guest : made.plan.host).id,
      body,
      clientId: `seed-${made.id}-${index}`,
    });
    last = message.seq;
  }
  return last;
}

type ReviewPlan = {
  /** Guest reviewing the host's home (rating, text). */
  byGuest?: [number, string];
  byHost?: [number, string];
  /** Days after completion each wrote. */
  guestDay?: number;
  hostDay?: number;
  /** The host answers the guest's review publicly. */
  hostResponse?: string;
};

const pastStays: { made: Made; reviews: ReviewPlan }[] = [];

/** A stay that already happened, with its reviews. */
async function past(plan: Plan, reviews: ReviewPlan = {}) {
  const made = await confirm(await request(plan));
  pastStays.push({ made, reviews });
  return made;
}

const GUEST_REVIEWS = [
  "The desk by the window was perfect for calls and the Wi-Fi never dropped once. The neighbourhood is full of good coffee.",
  "Exactly as described. Quiet, bright, and the kitchen had everything. We felt at home from the first evening.",
  "A lovely home with a real workspace. Check-in was easy and the house notes were really thoughtful.",
  "Great location, everything walkable. The bed was comfortable and the flat was spotless when we arrived.",
  "Lovely stay overall. The street gets a bit noisy on weekends, but the office room made up for it.",
];
const HOST_REVIEWS = [
  "A wonderful guest: left the home tidy, watered the plants and communicated clearly throughout.",
  "Easy, friendly and respectful of the house rules. Welcome back any time.",
  "Everything was perfect. The home was cleaner than when I left it!",
  "Great communication before and during the stay. Would happily swap again.",
];

// ── Backdating ──────────────────────────────────────────────────────────

/** Moves an exchange's timestamps to when the story says they happened. */
async function backdate(made: Made, decidedAt: Date | null) {
  const id = made.id;
  const requestedAt = made.requestedAt;
  await db.execute(sql`
    update exchanges set created_at = ${requestedAt.toISOString()}::timestamptz,
      decided_at = coalesce(${decidedAt?.toISOString() ?? null}::timestamptz, decided_at),
      updated_at = greatest(coalesce(completed_at, ${requestedAt.toISOString()}::timestamptz), coalesce(${decidedAt?.toISOString() ?? null}::timestamptz, ${requestedAt.toISOString()}::timestamptz))
    where id = ${id}::uuid
  `);
  await db.execute(sql`
    update exchange_events ev set created_at = case
      when ev.to_status = 'requested' then ${requestedAt.toISOString()}::timestamptz
      when ev.to_status = 'completed' then e.completed_at
      else coalesce(${decidedAt?.toISOString() ?? null}::timestamptz, ev.created_at)
    end
    from exchanges e where e.id = ev.exchange_id and ev.exchange_id = ${id}::uuid
  `);
  // Messages spread out from the request, a few hours apart, never later
  // than now.
  await db.execute(sql`
    update messages m set created_at = least(now(), ${requestedAt.toISOString()}::timestamptz
      + (r.n * interval '5 hours'))
    from (
      select id, row_number() over (order by seq) - 1 as n from messages
      where conversation_id = ${made.conversationId}::uuid
    ) r
    where m.id = r.id
  `);
  await db.execute(sql`
    update conversations set
      created_at = ${requestedAt.toISOString()}::timestamptz,
      last_message_at = (select max(created_at) from messages where conversation_id = ${made.conversationId}::uuid)
    where id = ${made.conversationId}::uuid
  `);
  await db.execute(sql`
    update points_ledger p set created_at = coalesce(
      (select min(check_in)::timestamptz + interval '15 hours' from calendar_entries where exchange_id = p.exchange_id),
      p.created_at)
    where p.exchange_id = ${id}::uuid
  `);
}

// ── The story ───────────────────────────────────────────────────────────

async function main() {
  console.log(`Seeding ${host}…`);
  await migrate(drizzle(pool), {
    migrationsFolder: path.resolve(import.meta.dirname, "../../db/migrations"),
  });
  await wipe();
  passwordHash = await hashPassword(PASSWORD);

  await people();
  await places();
  await story();
  await crowd();
  await reports();
  await photosOfHomes();
  await homesVerified();
  await finish();

  const mismatches = await auditPoints(db);
  if (mismatches.length) {
    throw new Error(`Points don't add up: ${JSON.stringify(mismatches)}`);
  }
  await report();
  await pool.end();
}

async function wipe() {
  const { rows } = await db.execute<{ tablename: string }>(sql`
    select tablename from pg_tables
    where schemaname = 'public' and tablename not in ('spatial_ref_sys')
  `);
  if (rows.length) {
    await db.execute(
      sql.raw(
        `truncate ${rows.map((r) => `"${r.tablename}"`).join(", ")} restart identity cascade`,
      ),
    );
  }
}

async function people() {
  const specs: MemberSpec[] = [
    // The main account: every kind of swap, as guest and as host.
    {
      key: "ana",
      email: "ana@example.com",
      name: "Ana",
      legalName: "Ana Mureșan",
      joinedDaysAgo: 420,
      verification: "verified",
      plan: { plan: "pro", status: "active" },
      bio: "Product designer from Cluj. I spend a few months a year living somewhere new, always with a proper desk.",
      work: "Product designer",
      languages: ["Romanian", "English", "Spanish"],
      wantsToVisit: ["Lisbon", "Mexico City", "Tokyo", "Cape Town"],
      phone: "+40 712 000 001",
      boughtPoints: 100000,
    },
    {
      key: "joao",
      email: "joao@example.com",
      name: "João",
      legalName: "João Ferreira",
      joinedDaysAgo: 600,
      verification: "verified",
      plan: { plan: "pro", status: "trialing" },
      bio: "Backend engineer. I swap my Alfama flat when I go climbing.",
      work: "Backend engineer",
      languages: ["Portuguese", "English", "Spanish"],
      wantsToVisit: ["Cluj-Napoca", "Berlin", "Tbilisi"],
    },
    {
      key: "mira",
      email: "mira@example.com",
      name: "Mira",
      joinedDaysAgo: 500,
      verification: "verified",
      bio: "Writer and podcast producer in Kreuzberg.",
      work: "Podcast producer",
      languages: ["German", "English"],
      wantsToVisit: ["Lisbon", "Cluj-Napoca", "Athens"],
    },
    {
      key: "tom",
      email: "tom@example.com",
      name: "Tom",
      joinedDaysAgo: 300,
      verification: "verified",
      bio: "Data engineer from Melbourne, working on Sydney hours from anywhere.",
      work: "Data engineer",
      languages: ["English"],
      wantsToVisit: ["Cluj-Napoca", "Kraków", "Tallinn"],
      boughtPoints: 40000,
    },
    {
      key: "wayan",
      email: "wayan@example.com",
      name: "Wayan",
      joinedDaysAgo: 380,
      verification: "verified",
      bio: "Surf photographer with a villa office in Canggu.",
      work: "Photographer",
      languages: ["Indonesian", "English"],
      wantsToVisit: ["Berlin", "Tokyo"],
    },
    {
      key: "lena",
      email: "lena@example.com",
      name: "Lena",
      joinedDaysAgo: 260,
      verification: "verified",
      bio: "UX researcher. Old Tbilisi balconies are my office.",
      work: "UX researcher",
      languages: ["Georgian", "English", "Russian"],
      wantsToVisit: ["Cluj-Napoca", "Lisbon"],
    },
    {
      key: "diego",
      email: "diego@example.com",
      name: "Diego",
      legalName: "Diego Ramírez",
      joinedDaysAgo: 340,
      verification: "verified",
      bio: "Architect in Roma Norte. I love Transylvanian towns and good bakeries.",
      work: "Architect",
      languages: ["Spanish", "English"],
      wantsToVisit: ["Cluj-Napoca", "Brașov", "Porto"],
    },
    {
      key: "kenji",
      email: "kenji@example.com",
      name: "Kenji",
      joinedDaysAgo: 450,
      verification: "verified",
      bio: "Game developer, quiet flat near the Shimokitazawa record shops.",
      work: "Game developer",
      languages: ["Japanese", "English"],
      wantsToVisit: ["Lisbon", "Seoul"],
    },
    {
      key: "marco",
      email: "marco@example.com",
      name: "Marco",
      joinedDaysAgo: 220,
      verification: "pending",
      bio: "Two homes, one in Porto and one by the beach in Lagos.",
      work: "Marketing lead",
      languages: ["Portuguese", "Italian", "English"],
      wantsToVisit: ["Cluj-Napoca", "Milan"],
    },
    {
      key: "priya",
      email: "priya@example.com",
      name: "Priya",
      joinedDaysAgo: 90,
      verification: "verified",
      bio: "ML engineer from London, slow travelling this year.",
      work: "ML engineer",
      languages: ["English", "Hindi"],
      wantsToVisit: ["Cluj-Napoca", "Tbilisi"],
      boughtPoints: 60000,
    },
    {
      key: "thandi",
      email: "thandi@example.com",
      name: "Thandi",
      joinedDaysAgo: 310,
      verification: "verified",
      bio: "Illustrator with a garden studio under Table Mountain.",
      work: "Illustrator",
      languages: ["English", "Xhosa"],
      wantsToVisit: ["Berlin", "Lisbon"],
    },
    {
      key: "carla",
      email: "carla@example.com",
      name: "Carla",
      joinedDaysAgo: 280,
      verification: "rejected",
      bio: "Teacher in Gràcia.",
      work: "Teacher",
      languages: ["Catalan", "Spanish", "English"],
      wantsToVisit: ["Paris"],
    },
    {
      key: "freja",
      email: "freja@example.com",
      name: "Freja",
      joinedDaysAgo: 330,
      verification: "verified",
      work: "Product manager",
      languages: ["Danish", "English"],
      wantsToVisit: ["Barcelona"],
    },
    {
      key: "noah",
      email: "noah@example.com",
      name: "Noah",
      joinedDaysAgo: 120,
      work: "Copywriter",
      languages: ["English"],
      wantsToVisit: ["Cluj-Napoca"],
    },
    {
      key: "lucia",
      email: "lucia@example.com",
      name: "Lucía",
      joinedDaysAgo: 400,
      verification: "verified",
      work: "Translator",
      languages: ["Spanish", "English", "French"],
      wantsToVisit: ["Cluj-Napoca", "Budapest"],
    },
    // Has no home: stays only with points. Staying at Ana's right now.
    {
      key: "sofia",
      email: "sofia@example.com",
      name: "Sofia",
      joinedDaysAgo: 150,
      verification: "verified",
      bio: "Between homes this year, paying with points.",
      work: "Software engineer",
      languages: ["Italian", "English"],
      boughtPoints: 40000,
    },
    // Set up, but never had Pro or paid: for trying out checkout.
    {
      key: "maya",
      email: "maya@example.com",
      name: "Maya",
      joinedDaysAgo: 45,
      verification: "verified",
      bio: "I write from wherever there's a quiet desk and good bread nearby.",
      work: "Editor",
      languages: ["English", "German"],
      wantsToVisit: ["Lisbon", "Cluj-Napoca"],
    },
    // Edge cases.
    {
      key: "elena",
      email: "new.member@example.com",
      name: "Elena",
      joinedDaysAgo: 1,
    },
    {
      key: "radu",
      email: "unverified@example.com",
      name: "Radu",
      joinedDaysAgo: 0,
      emailVerified: false,
    },
    {
      key: "ioana",
      email: "draft.host@example.com",
      name: "Ioana",
      joinedDaysAgo: 14,
      work: "Accountant",
      languages: ["Romanian", "English"],
      wantsToVisit: ["Valencia"],
    },
    {
      key: "pierre",
      email: "paused.host@example.com",
      name: "Pierre",
      joinedDaysAgo: 520,
      verification: "verified",
      work: "Chef",
      languages: ["French", "English"],
      wantsToVisit: ["Tokyo"],
    },
    {
      key: "troll",
      email: "blocked@example.com",
      name: "Vlad",
      joinedDaysAgo: 60,
    },
    {
      key: "spam",
      email: "suspended@example.com",
      name: "Best Deals",
      joinedDaysAgo: 30,
      status: "suspended",
    },
    {
      key: "team",
      email: "team@example.com",
      name: "Swapyx team",
      joinedDaysAgo: 900,
      welcome: false,
    },
    {
      key: "leaving",
      email: "leaving@example.com",
      name: "Greta",
      joinedDaysAgo: 700,
      status: "pending_deletion",
      wantsToVisit: [],
      boughtPoints: 20000,
    },
    {
      key: "ro",
      email: "mihai@example.com",
      name: "Mihai",
      joinedDaysAgo: 200,
      verification: "verified",
      work: "Mountain guide",
      languages: ["Romanian", "English", "German"],
      wantsToVisit: ["Tenerife", "Funchal"],
      locale: "ro",
    },
  ];
  for (const spec of specs) await createMember(spec);
}

async function places() {
  const office = ["monitor", "ergonomic_chair", "fiber_internet"];
  const specs: HomeSpec[] = [
    {
      key: "ana",
      owner: "ana",
      place: "cluj",
      title: "Old-town flat with a quiet study",
      description:
        "Second floor of a 1900s building by the central park. The study has a door, a 27-inch monitor and a view over the roofs. Cafés and the botanical garden are five minutes away.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 3,
      sizeM2: 74,
      wifiMbps: 500,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      workspaceNote: 'Study with a door, 27" monitor, standing desk',
      amenities: [
        ...office,
        "standing_desk",
        "washing_machine",
        "dishwasher",
        "heating",
        "balcony",
        "full_kitchen",
        "bikes",
      ],
      houseRules: ["No smoking", "Quiet after 22:00"],
      minNights: 14,
      maxNights: 120,
      publishedDaysAgo: 400,
    },
    {
      key: "joao",
      owner: "joao",
      place: "lisbon",
      title: "Sunny flat above the river with a real office",
      description:
        "Third floor of a tiled 1900s building, with morning light and a view over the rooftops to the Tagus. The office has its own door, so calls stay calls.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 3,
      sizeM2: 78,
      wifiMbps: 410,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      workspaceNote: "Separate office with a door",
      amenities: [
        ...office,
        "standing_desk",
        "washing_machine",
        "dishwasher",
        "balcony",
        "air_conditioning",
        "full_kitchen",
        "bikes",
      ],
      houseRules: ["No smoking", "Plants need water twice a week"],
      minNights: 21,
      maxNights: 84,
      publishedDaysAgo: 580,
    },
    {
      key: "mira",
      owner: "mira",
      place: "berlin",
      title: "Kreuzberg loft with a podcast corner",
      description:
        "A wide loft on the canal with a soundproofed recording corner, a big table for two laptops and a bakery downstairs.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
      sizeM2: 65,
      wifiMbps: 250,
      hasWorkspace: true,
      workspaceNote: "Big table by the window, acoustic panels",
      amenities: [
        "monitor",
        "washing_machine",
        "heating",
        "elevator",
        "full_kitchen",
        "bikes",
      ],
      minNights: 7,
      maxNights: 60,
      publishedDaysAgo: 480,
    },
    {
      key: "wayan",
      owner: "wayan",
      place: "bali",
      title: "Villa with a pool and an air-conditioned office",
      description:
        "A small villa between rice fields and the beach. The office is a cool glass cube with backup internet, and the pool is two steps away.",
      homeType: "house",
      bedrooms: 2,
      sleeps: 4,
      sizeM2: 140,
      wifiMbps: 150,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      workspaceNote: "Glass office cube, backup 4G router",
      amenities: [
        "pool",
        "garden",
        "air_conditioning",
        "backup_internet",
        "monitor",
        "full_kitchen",
        "parking",
      ],
      acceptsSwaps: true,
      minNights: 14,
      maxNights: 180,
      publishedDaysAgo: 360,
    },
    {
      key: "lena",
      owner: "lena",
      place: "tbilisi",
      title: "Balcony flat in old Sololaki",
      description:
        "High ceilings, a carved wooden balcony and a desk facing the hills. Five minutes to the sulphur baths.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 4,
      sizeM2: 90,
      wifiMbps: 100,
      hasWorkspace: true,
      amenities: ["balcony", "heating", "washing_machine", "full_kitchen"],
      minNights: 14,
      maxNights: 120,
      publishedDaysAgo: 250,
    },
    {
      key: "diego",
      owner: "diego",
      place: "mexicocity",
      title: "Roma Norte apartment with a drafting studio",
      description:
        "Light-filled corner apartment on a tree-lined street. The studio has a long drafting table, the terrace has jacarandas.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 3,
      sizeM2: 95,
      wifiMbps: 300,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      workspaceNote: "Studio with a door and a drafting table",
      amenities: [...office, "terrace", "washing_machine", "full_kitchen"],
      minNights: 14,
      maxNights: 90,
      publishedDaysAgo: 330,
    },
    {
      key: "kenji",
      owner: "kenji",
      place: "tokyo",
      title: "Compact Shimokitazawa flat, fibre and a corner desk",
      description:
        "Small, calm and very well connected: two train lines, record shops and izakayas around the corner.",
      homeType: "studio",
      bedrooms: 0,
      beds: 1,
      sleeps: 2,
      sizeM2: 32,
      wifiMbps: 1000,
      hasWorkspace: true,
      workspaceNote: "Corner desk with an ergonomic chair",
      amenities: [
        "fiber_internet",
        "ergonomic_chair",
        "air_conditioning",
        "washing_machine",
      ],
      acceptsSwaps: true,
      minNights: 7,
      maxNights: 60,
      publishedDaysAgo: 440,
    },
    {
      key: "marco-porto",
      owner: "marco",
      place: "porto",
      title: "Cedofeita flat near the galleries",
      description:
        "A renovated flat on the gallery street, with a desk in the bedroom and a small balcony.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
      sizeM2: 55,
      wifiMbps: 200,
      hasWorkspace: true,
      amenities: ["balcony", "washing_machine", "full_kitchen"],
      publishedDaysAgo: 210,
    },
    {
      key: "marco-lagos",
      owner: "marco",
      place: "algarve",
      title: "Beach house in Lagos with a sea-view office",
      description:
        "A whitewashed house a short walk from Meia Praia. Work facing the sea, surf after lunch.",
      homeType: "house",
      bedrooms: 3,
      sleeps: 6,
      sizeM2: 130,
      wifiMbps: 120,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      amenities: [
        "sea_view",
        "terrace",
        "parking",
        "pets_allowed",
        "kid_friendly",
        "washing_machine",
        "dishwasher",
      ],
      minNights: 7,
      maxNights: 60,
      publishedDaysAgo: 150,
    },
    {
      key: "thandi",
      owner: "thandi",
      place: "capetown",
      title: "Garden studio under Table Mountain",
      description:
        "A self-contained studio in a leafy garden with a big worktable and mountain views.",
      homeType: "studio",
      bedrooms: 0,
      beds: 1,
      sleeps: 2,
      sizeM2: 40,
      wifiMbps: 80,
      hasWorkspace: true,
      amenities: ["garden", "mountain_view", "parking", "backup_internet"],
      minNights: 14,
      maxNights: 120,
      publishedDaysAgo: 300,
    },
    {
      key: "carla",
      owner: "carla",
      place: "barcelona",
      title: "Gràcia flat with a plant-filled terrace",
      description:
        "A quiet flat on a pedestrian street, with a terrace full of plants and a small desk.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 4,
      sizeM2: 70,
      wifiMbps: 300,
      hasWorkspace: true,
      amenities: [
        "terrace",
        "air_conditioning",
        "washing_machine",
        "elevator",
        "kid_friendly",
      ],
      publishedDaysAgo: 270,
    },
    {
      key: "freja",
      owner: "freja",
      place: "copenhagen",
      title: "Nørrebro flat by the lakes",
      description:
        "Scandinavian calm, a bike for each guest and a desk by the window.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
      sizeM2: 58,
      wifiMbps: 500,
      hasWorkspace: true,
      amenities: ["bikes", "heating", "washing_machine", "fiber_internet"],
      publishedDaysAgo: 320,
    },
    {
      key: "lucia",
      owner: "lucia",
      place: "buenosaires",
      title: "Palermo apartment with a reading room",
      description:
        "Big windows, a reading room that doubles as an office, and the parks a block away.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 3,
      sizeM2: 85,
      wifiMbps: 300,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      amenities: [...office, "balcony", "air_conditioning"],
      publishedDaysAgo: 390,
    },
    {
      key: "noah",
      owner: "noah",
      place: "london",
      title: "Hackney flat near the canal",
      description:
        "A one-bedroom flat with a desk nook, two minutes from the canal and the market.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
      sizeM2: 48,
      wifiMbps: 150,
      hasWorkspace: true,
      amenities: ["washing_machine", "heating"],
      publishedDaysAgo: 110,
    },
    {
      key: "ro",
      owner: "ro",
      place: "brasov",
      title: "Mountain-view house in Șchei",
      description:
        "A restored house in the old Șchei quarter, with a fireplace, a garden and a desk facing Tâmpa.",
      homeType: "house",
      bedrooms: 3,
      sleeps: 6,
      sizeM2: 120,
      wifiMbps: 300,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      amenities: [
        "fireplace",
        "garden",
        "mountain_view",
        "parking",
        "pets_allowed",
        "kid_friendly",
      ],
      minNights: 7,
      maxNights: 120,
      publishedDaysAgo: 190,
    },
    // Not in search: a draft, a paused home and an archived one.
    {
      key: "ioana-draft",
      owner: "ioana",
      place: "bucharest",
      status: "draft",
      title: "Cotroceni flat (draft)",
      description: "",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
    },
    {
      key: "pierre-paused",
      owner: "pierre",
      place: "paris",
      status: "paused",
      title: "Marais flat with a chef's kitchen",
      description: "Paused while I renovate the kitchen.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
      sizeM2: 50,
      wifiMbps: 200,
      hasWorkspace: true,
      amenities: ["full_kitchen", "elevator"],
      publishedDaysAgo: 500,
    },
    {
      key: "pierre-archived",
      owner: "pierre",
      place: "lyon",
      status: "archived",
      title: "Croix-Rousse flat (sold)",
      description: "I sold this flat.",
      homeType: "apartment",
      bedrooms: 2,
      sleeps: 4,
      publishedDaysAgo: 600,
    },
    // The suspended member's home must never show up anywhere.
    {
      key: "spam",
      owner: "spam",
      place: "lisbon",
      area: 2,
      title: "CHEAP!!! Best flat, write on WhatsApp",
      description: "Too good to be true.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 2,
      publishedDaysAgo: 25,
    },
    {
      key: "troll",
      owner: "troll",
      place: "cluj",
      area: 1,
      title: "Room in Grigorescu",
      description: "A room with a desk near the river.",
      homeType: "apartment",
      bedrooms: 1,
      sleeps: 1,
      wifiMbps: 50,
      publishedDaysAgo: 50,
    },
  ];
  for (const spec of specs) await createHome(spec);
}

async function story() {
  // ── Ana's history ────────────────────────────────────────────────
  // 1. A reciprocal swap with João, both reviewed, Ana answered.
  await past(
    {
      guest: "ana",
      host: "joao",
      home: "joao",
      guestHome: "ana",
      checkIn: -230,
      nights: 28,
      hostCheckIn: -200,
      hostNights: 21,
    },
    {
      byGuest: [
        5,
        "João's office is the real thing. I shipped a launch from that desk and never once fought the Wi-Fi. He left a handwritten list of the best pastelarias.",
      ],
      byHost: [
        5,
        "Ana took wonderful care of the flat and left a jar of Transylvanian honey. Welcome back any time!",
      ],
      hostResponse:
        "Obrigado Ana! The honey is long gone, come back with more.",
    },
  );
  // 2. Ana paid points for a month at Mira's.
  await past(
    { guest: "ana", host: "mira", home: "mira", checkIn: -150, nights: 21 },
    { byGuest: [4, GUEST_REVIEWS[4]!], byHost: [5, HOST_REVIEWS[0]!] },
  );
  // 3. Tom stayed at Ana's with points; only Tom wrote, the window closed.
  await past(
    { guest: "tom", host: "ana", home: "ana", checkIn: -75, nights: 28 },
    {
      byGuest: [
        5,
        "Cluj was a lovely surprise and Ana's study is the best home office I've worked in. Great cafés nearby.",
      ],
    },
  );
  // 4. Ana at Wayan's, finished 5 days ago: Wayan wrote, Ana still has to.
  await past(
    { guest: "ana", host: "wayan", home: "wayan", checkIn: -33, nights: 28 },
    {
      byHost: [
        5,
        "Ana was a dream guest: careful with the villa and the pool, and great company at the warung.",
      ],
      hostDay: 1,
    },
  );
  // 5. A reciprocal swap with Lena that ended 12 days ago: nobody reviewed
  //    yet, so the review reminder goes out on the next jobs run.
  await past({
    guest: "lena",
    host: "ana",
    home: "ana",
    guestHome: "lena",
    checkIn: -40,
    nights: 27,
    hostCheckIn: -31,
    hostNights: 2 + 14,
  });

  // ── Ana now and next ─────────────────────────────────────────────
  // Sofia is staying at Ana's home right now (points already paid).
  const sofia = await confirm(
    await request({
      guest: "sofia",
      host: "ana",
      home: "ana",
      checkIn: -3,
      nights: 28,
      leadDays: 30,
    }),
  );
  await chat(sofia, [
    [
      "host",
      "Welcome! The keys are in the lockbox, code in the house notes. The heating dial is by the door.",
    ],
    [
      "guest",
      "Arrived, the flat is lovely and the study is perfect. Thank you!",
    ],
  ]);
  backdates.push({ made: sofia, decidedAt: null });

  // Ana goes to Kenji's in exactly 7 days: the trip reminder is due today.
  const kenji = await confirm(
    await request({
      guest: "ana",
      host: "kenji",
      home: "kenji",
      checkIn: 7,
      nights: 14,
      leadDays: 30,
    }),
  );
  await chat(kenji, [
    [
      "host",
      "Looking forward to hosting you! I'll leave a Suica card on the desk.",
    ],
  ]);

  // A confirmed two-way swap with Diego in a few weeks, with an unread
  // message waiting for Ana.
  const diego = await confirm(
    await request({
      guest: "ana",
      host: "diego",
      home: "diego",
      guestHome: "ana",
      checkIn: 45,
      nights: 28,
      hostCheckIn: 50,
      hostNights: 28,
      leadDays: 60,
    }),
  );
  const seq = await chat(diego, [
    [
      "host",
      "So happy this worked out! Do you want me to leave the drafting table cleared for you?",
    ],
    ["guest", "Yes please! And any tips for good coffee near the flat?"],
    [
      "host",
      "Café Avellaneda, two blocks away. My phone is +52 55 0000 0000 if you need anything.",
    ],
  ]);
  await markRead(db, {
    conversationId: diego.conversationId,
    userId: m("diego").id,
    upToSeq: seq,
  });

  // Requests waiting for Ana's answer: a swap offer and a points stay.
  await request({
    guest: "marco",
    host: "ana",
    home: "ana",
    guestHome: "marco-porto",
    checkIn: 120,
    nights: 21,
    leadDays: 0,
    settle: true,
    note: "Ciao Ana! I'd love to spend some weeks in Cluj in spring, and you could have my Porto flat at the same time.",
  });
  await request({
    guest: "priya",
    host: "ana",
    home: "ana",
    checkIn: 160,
    nights: 30,
    leadDays: 0,
    note: "Hi Ana! I'm an ML engineer slow travelling this year. Your study looks perfect for a month of focused work.",
  });
  // Ana's own request still waiting for Thandi.
  await request({
    guest: "ana",
    host: "thandi",
    home: "thandi",
    checkIn: 200,
    nights: 28,
    leadDays: 0,
    note: "Hi Thandi! Your garden studio looks magical. I'd love to come in winter and pay in points.",
  });

  // Ana asked Mira for another stay; Mira suggested later dates, so now it
  // waits for Ana.
  const mira = await request({
    guest: "ana",
    host: "mira",
    home: "mira",
    checkIn: 140,
    nights: 14,
    leadDays: 0,
    note: "Hi Mira! I'd love to come back to Kreuzberg for two weeks, the podcast corner spoiled me.",
  });
  await proposeDates(db, {
    exchangeId: mira.id,
    memberId: m("mira").id,
    offerNumber: 1,
    checkIn: d(147),
    checkOut: d(163),
    note: "You're always welcome! I'm recording at home that first week. Would one week later work, and stay two days longer?",
  });

  // Closed requests: declined by Carla, withdrawn by Ana, expired from
  // Noah, and a confirmed swap Lucía had to cancel.
  const declined = await request({
    guest: "ana",
    host: "carla",
    home: "carla",
    checkIn: 90,
    nights: 14,
    leadDays: 130,
  });
  await declineExchange(db, {
    exchangeId: declined.id,
    hostId: m("carla").id,
    reason: "My sister is staying those weeks, sorry!",
  });
  backdates.push({ made: declined, decidedAt: at(-39) });

  const withdrawn = await request({
    guest: "ana",
    host: "freja",
    home: "freja",
    checkIn: 100,
    nights: 14,
    leadDays: 140,
  });
  await withdrawExchange(db, {
    exchangeId: withdrawn.id,
    requesterId: m("ana").id,
  });
  backdates.push({ made: withdrawn, decidedAt: at(-38) });

  const expiring = await request({
    guest: "noah",
    host: "ana",
    home: "ana",
    guestHome: "noah",
    checkIn: 80,
    nights: 14,
    leadDays: 90,
    note: "Hi Ana, would you swap with my London flat in a couple of months?",
  });
  await expireRequests(
    db,
    new Date(expiring.requestedAt.getTime() + 80 * 3_600_000),
  );
  backdates.push({ made: expiring, decidedAt: null });

  const cancelled = await confirm(
    await request({
      guest: "ana",
      host: "lucia",
      home: "lucia",
      checkIn: 60,
      nights: 21,
      leadDays: 70,
    }),
  );
  await cancelExchange(db, {
    exchangeId: cancelled.id,
    actorId: m("lucia").id,
    reason:
      "A family emergency means I can't leave the flat. I'm so sorry, Ana.",
    today: TODAY,
  });

  // Ana closed two weeks of her calendar and blocked a member.
  await blockDates(db, {
    ownerId: m("ana").id,
    listingId: h("ana"),
    checkIn: d(250),
    checkOut: d(264),
  });
  await blockMember(db, { blockerId: m("ana").id, blockedId: m("troll").id });

  // ── Other members' stories ───────────────────────────────────────
  // Marco: two homes, one booked by Mihai next month.
  await confirm(
    await request({
      guest: "ro",
      host: "marco",
      home: "marco-lagos",
      guestHome: "ro",
      checkIn: 30,
      nights: 14,
      hostCheckIn: 70,
      hostNights: 10,
      leadDays: 45,
    }),
  );
  // Priya also has a request out to Lena.
  await request({
    guest: "priya",
    host: "lena",
    home: "lena",
    checkIn: 90,
    nights: 30,
    leadDays: 0,
  });
  // Greta, leaving: an old completed stay keeps her history.
  await past(
    { guest: "leaving", host: "mira", home: "mira", checkIn: -300, nights: 10 },
    { byGuest: [4, GUEST_REVIEWS[1]!], byHost: [4, HOST_REVIEWS[1]!] },
  );
}

/** About forty more hosts around the world, with some history, so the
 *  map and the search have something to show. */
async function crowd() {
  const first = [
    "Alex",
    "Sam",
    "Jonas",
    "Inès",
    "Mateo",
    "Yuki",
    "Aisha",
    "Leo",
    "Nora",
    "Omar",
    "Elif",
    "Hugo",
    "Zoe",
    "Ravi",
    "Maja",
    "Tomás",
    "Chloé",
    "Ivan",
    "Hana",
    "Felix",
    "Amara",
    "Luca",
    "Sara",
    "Kofi",
    "Mia",
    "Pablo",
    "Ingrid",
    "Arjun",
    "Clara",
    "Dmitri",
    "Lucas",
    "Ewa",
    "Nils",
    "Bea",
    "Karim",
    "Ada",
    "Teo",
    "Lina",
  ];
  const jobs = [
    "Software engineer",
    "Designer",
    "Writer",
    "Consultant",
    "Researcher",
    "Product manager",
    "Photographer",
    "Translator",
    "Data analyst",
    "Marketing lead",
    "Architect",
    "Teacher (online)",
  ];
  const langs = [
    "English",
    "Spanish",
    "French",
    "German",
    "Portuguese",
    "Italian",
    "Romanian",
    "Japanese",
  ];
  const titles = {
    apartment: [
      "Bright flat with a desk by the window",
      "Quiet apartment with a dedicated office",
      "Top-floor flat with a view",
      "Renovated apartment near the old town",
      "Calm flat with fast fibre",
    ],
    house: [
      "Family house with a garden office",
      "Townhouse with a terrace and a study",
      "House by the sea with room to work",
    ],
    studio: ["Cosy studio with a corner desk", "Studio loft with big windows"],
  } as const;
  const cityKeys = Object.keys(PLACES).filter((key) => key !== "cluj");
  const crowdKeys: string[] = [];

  for (let i = 0; i < first.length; i++) {
    const key = `crowd${i}`;
    const placeKey = cityKeys[i % cityKeys.length]!;
    const wants = sample(
      [
        "Cluj-Napoca",
        "Lisbon",
        "Berlin",
        "Tokyo",
        "Mexico City",
        "Barcelona",
        "Tbilisi",
        "Cape Town",
        "Brașov",
      ],
      between(1, 3),
    );
    await createMember({
      key,
      email: `${first[i]!.toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")}.${i}@example.com`,
      name: first[i]!,
      joinedDaysAgo: between(60, 700),
      verification: random() < 0.6 ? "verified" : undefined,
      work: pick(jobs),
      languages: [
        "English",
        ...sample(
          langs.filter((l) => l !== "English"),
          between(0, 2),
        ),
      ],
      wantsToVisit: wants,
      bio: `${pick(jobs)} who likes to live somewhere new for a month or two.`,
      boughtPoints: 60000,
    });
    const homeType = pick([
      "apartment",
      "apartment",
      "apartment",
      "house",
      "studio",
    ] as const);
    const bedrooms =
      homeType === "studio" ? 0 : between(1, homeType === "house" ? 4 : 3);
    const office = random() < 0.35;
    const workspace = office || random() < 0.7;
    const amenityPool = [
      "washing_machine",
      "dryer",
      "dishwasher",
      "air_conditioning",
      "heating",
      "balcony",
      "terrace",
      "garden",
      "pool",
      "parking",
      "elevator",
      "bikes",
      "gym",
      "fireplace",
      "full_kitchen",
      "pets_allowed",
      "kid_friendly",
      "step_free_access",
      "monitor",
      "ergonomic_chair",
      "standing_desk",
      "fiber_internet",
      "backup_internet",
      "sea_view",
      "mountain_view",
    ];
    const place = PLACES[placeKey]!;
    await createHome({
      key,
      owner: key,
      place: placeKey as keyof typeof PLACES,
      area: between(0, place.areas.length - 1),
      title: pick(titles[homeType]),
      description: `A ${homeType} in ${place.city} that works as well for living as for working: good light, a proper table and shops within a few minutes' walk.`,
      homeType,
      bedrooms,
      sleeps: Math.max(1, bedrooms * 2 - between(0, 1)),
      sizeM2: homeType === "studio" ? between(25, 45) : between(45, 160),
      wifiMbps:
        random() < 0.1 ? null : pick([30, 60, 100, 150, 250, 300, 500, 1000]),
      hasWorkspace: workspace,
      hasOfficeWithDoor: office,
      workspaceNote: office
        ? "Separate room with a door"
        : workspace
          ? "Desk in the living room"
          : undefined,
      amenities: sample(amenityPool, between(2, 8)),
      acceptsSwaps: random() < 0.85,
      acceptsPoints: true,
      minNights: pick([7, 7, 14, 21, 30]),
      maxNights: pick([30, 60, 90, 180]),
      publishedDaysAgo: between(20, 500),
    });
    crowdKeys.push(key);
  }

  // A few past stays between them, so most homes have reviews. Each home
  // hosts at most one stay per 40-day slot, so calendars never overlap.
  for (const [i, host] of crowdKeys.entries()) {
    const stays = between(0, 3);
    for (let s = 0; s < stays; s++) {
      const guest = crowdKeys[(i + 7 + s * 5) % crowdKeys.length]!;
      if (guest === host) continue;
      const checkIn = -400 + s * 110 + between(0, 20);
      // Guests buy the points they need for the stay.
      await grantPoints(db, {
        userId: m(guest).id,
        kind: "purchase",
        amount: stayPoints(homes.get(host)!.pointsPerNight, stayLength(host))
          .total,
        description: "Bought points",
        idempotencyKey: `seed:topup:${guest}:${host}:${s}`,
      });
      try {
        await past(
          { guest, host, home: host, checkIn, nights: stayLength(host) },
          {
            byGuest:
              random() < 0.9
                ? [pick([5, 5, 5, 4, 4, 3]), pick(GUEST_REVIEWS)]
                : undefined,
            byHost:
              random() < 0.8
                ? [pick([5, 5, 4]), pick(HOST_REVIEWS)]
                : undefined,
            guestDay: between(1, 6),
            hostDay: between(1, 6),
          },
        );
      } catch (error) {
        // A home whose stay length doesn't fit: skip that stay.
        if ((error as { code?: string }).code !== "INVALID") throw error;
      }
    }
  }
}

/** Two weeks, or whatever the home's minimum and maximum allow. */
function stayLength(homeKey: string): number {
  const spec = homes.get(homeKey)!.spec;
  return Math.min(Math.max(14, spec.minNights ?? 7), spec.maxNights ?? 90);
}

async function finish() {
  // Past stays end now: points move to the hosts, swaps complete.
  await completeFinishedExchanges(db, TODAY);
  // Their conversations were read long ago; only current ones have news.
  await db.execute(sql`
    update conversation_participants p set last_read_seq = c.last_message_seq
    from conversations c join exchanges e on e.id = c.exchange_id
    where c.id = p.conversation_id
      and e.status not in ('requested', 'confirmed')
  `);

  // Give each past stay its real completion date, then the reviews.
  for (const { made, reviews } of pastStays) {
    const plan = made.plan;
    const lastOut = Math.max(
      plan.checkIn + plan.nights,
      plan.guestHome
        ? (plan.hostCheckIn ?? plan.checkIn) + (plan.hostNights ?? plan.nights)
        : -Infinity,
    );
    const completedAt = at(lastOut, 11);
    await db.execute(sql`
      update exchanges set completed_at = ${completedAt.toISOString()}::timestamptz
      where id = ${made.id}::uuid
    `);
    const write = async (
      who: "guest" | "host",
      review?: [number, string],
      day = 2,
    ) => {
      if (!review) return null;
      const when = new Date(
        Math.min(completedAt.getTime() + day * DAY, NOW.getTime() - 3_600_000),
      );
      return submitReview(db, {
        exchangeId: made.id,
        authorId: m(who === "guest" ? plan.guest : plan.host).id,
        rating: review[0],
        ratings:
          who === "guest"
            ? { accuracy: review[0], cleanliness: review[0], communication: 5 }
            : { communication: 5 },
        body: review[1],
        now: when,
      });
    };
    const guestReview = await write("guest", reviews.byGuest, reviews.guestDay);
    await write("host", reviews.byHost, reviews.hostDay);
    // Each review gets the time it was written; a reveal the time of the
    // second one.
    await db.execute(sql`
      update reviews set created_at = least(now() - interval '1 hour',
        ${completedAt.toISOString()}::timestamptz + make_interval(days => case
          when author_id = ${m(plan.guest).id}::uuid then ${reviews.guestDay ?? 2}::int
          else ${reviews.hostDay ?? 2}::int end))
      where exchange_id = ${made.id}::uuid
    `);
    await db.execute(sql`
      update reviews set published_at = (select max(created_at) from reviews where exchange_id = ${made.id}::uuid)
      where exchange_id = ${made.id}::uuid and published_at is not null
    `);
    if (reviews.hostResponse && guestReview) {
      await respondToReview(db, {
        reviewId: guestReview.reviewId,
        subjectId: m(plan.host).id,
        body: reviews.hostResponse,
      });
    }
    backdates.push({ made, decidedAt: null });
  }

  // Lone reviews whose 14 days are over become public.
  await publishDueReviews(db, NOW);
  await db.execute(sql`
    update reviews r set published_at = e.completed_at + interval '14 days'
    from exchanges e
    where e.id = r.exchange_id and r.published_at is not null
      and e.completed_at + interval '14 days' < now()
      and (select count(*) from reviews x where x.exchange_id = r.exchange_id) = 1
  `);
  await db.execute(sql`
    update reviews set responded_at = published_at + interval '1 day'
    where response is not null and published_at + interval '1 day' < now()
  `);

  for (const { made, decidedAt } of backdates) await backdate(made, decidedAt);

  // Ana's settings: match alerts off, news on.
  await db.insert(notificationPreferences).values([
    {
      userId: m("ana").id,
      category: "matches",
      channel: "email",
      enabled: false,
    },
    { userId: m("ana").id, category: "news", channel: "email", enabled: true },
    {
      userId: m("ana").id,
      category: "messages",
      channel: "sms",
      enabled: false,
    },
  ]);
  await db.insert(securityEvents).values([
    {
      userId: m("ana").id,
      type: "sign_in",
      ip: "86.120.0.1",
      userAgent: "Safari on macOS",
      location: "Cluj-Napoca, RO",
      createdAt: at(-1, 8),
    },
    {
      userId: m("ana").id,
      type: "new_device",
      ip: "103.10.0.7",
      userAgent: "Chrome on Android",
      location: "Canggu, ID",
      createdAt: at(-30, 3),
    },
    {
      userId: m("ana").id,
      type: "password_changed",
      ip: "86.120.0.1",
      userAgent: "Safari on macOS",
      location: "Cluj-Napoca, RO",
      createdAt: at(-90, 17),
    },
  ]);
  await db.insert(dataRequests).values({
    userId: m("leaving").id,
    kind: "deletion",
    status: "requested",
    createdAt: at(-5),
  });

  // Seeding queued e-mails for everything above; mark them done so the
  // first jobs run doesn't send hundreds. --with-emails keeps them.
  if (!args.has("--with-emails")) {
    await db.execute(
      sql`update outbox_events set processed_at = now() where processed_at is null`,
    );
  }
}

/** Three reports to decide, for the team's screen at /admin/reports. */
async function reports() {
  await db
    .update(users)
    .set({ isStaff: true })
    .where(eq(users.id, m("team").id));
  const { rows } = await db.execute<{ id: string }>(sql`
    select c.id from conversations c join exchanges e on e.id = c.exchange_id
    where e.requester_id = ${m("priya").id}::uuid
      and e.host_id = ${m("lena").id}::uuid
    order by c.created_at desc limit 1
  `);
  const file = (
    from: { key: string } | { name: string; email: string },
    path: string,
    category: ReportCategory,
    explanation: string,
  ) => {
    const member = "key" in from ? m(from.key) : null;
    const sender = member ?? (from as { name: string; email: string });
    return submitReport(db, {
      category,
      explanation,
      reporterName: sender.name,
      reporterEmail: sender.email,
      reporterId: member?.id ?? null,
      goodFaith: true,
      targetUrl: `https://swapyx.com${path}`,
      targetPath: path,
    });
  };
  await file(
    { name: "Dana", email: "dana@example.com" },
    `/homes/${h("troll")}`,
    "fake_listing",
    "I know this building and there is no such room in it. The description is copied from another website.",
  );
  await file(
    { key: "ana" },
    `/homes/${h("troll")}`,
    "safety_risk",
    "He kept writing after I said no, and told me he knows which street I live on. I blocked him.",
  );
  await file(
    { key: "priya" },
    `/messages/${rows[0]!.id}`,
    "scam_or_fraud",
    "She asked me to send a deposit by bank transfer before she says yes to the dates.",
  );
}

/** Their size. One is smaller, in the same shape. */
const PHOTO_WIDTH = 1920;
const PHOTO_HEIGHT = 1280;
/** Where the test homes' photos live: the test site's Cloudflare R2 bucket. */
const PHOTOS_URL = "https://photos-test.swapyx.com/homes";

/** Whether a file is gone. Without an answer, we take it to be there. */
async function isGone(address: string): Promise<boolean> {
  try {
    const response = await fetch(address, {
      method: "HEAD",
      signal: AbortSignal.timeout(10_000),
    });
    return response.status === 404;
  } catch {
    return false;
  }
}

/**
 * Gives the homes back their photos. The files outlive a seed; this only
 * points the new homes at them. home-photos.json lists, in order, each
 * photo's file name and what it shows. Deleting a photo on the test site
 * deletes its file for good, so those are left out, with a warning.
 */
async function photosOfHomes() {
  const all = Object.entries(homePhotos).flatMap(([home, photos]) =>
    Object.entries(photos).map(([name, room]) => ({ home, name, room })),
  );
  const gone = new Set<string>();
  for (let i = 0; i < all.length; i += 40) {
    await Promise.all(
      all.slice(i, i + 40).map(async ({ name }) => {
        if (await isGone(`${PHOTOS_URL}/${name}-large.webp`)) gone.add(name);
      }),
    );
  }
  const positions = new Map<string, number>();
  await db.insert(listingPhotos).values(
    all
      .filter(({ name }) => !gone.has(name))
      .map(({ home, name, room }) => {
        const position = positions.get(home) ?? 0;
        positions.set(home, position + 1);
        return {
          listingId: h(home),
          position,
          room,
          largeUrl: `${PHOTOS_URL}/${name}-large.webp`,
          cardUrl: `${PHOTOS_URL}/${name}-card.webp`,
          width: PHOTO_WIDTH,
          height: PHOTO_HEIGHT,
        };
      }),
  );
  if (gone.size) {
    console.warn(`${gone.size} home photos no longer exist and were left out.`);
  }
}

/** The code in packages/seed/photos. */
const PHOTO_CODE = "K7RP4M";

/** Verified homes, and Lena's waiting for the team at /admin/homes. */
async function homesVerified() {
  const photo = (kind: string) =>
    readFileSync(path.resolve(import.meta.dirname, `../photos/${kind}.webp`));
  const photos = { inside: photo("inside"), door: photo("door") };
  const send = async (home: string, now: Date, metres: number) => {
    const { id: listingId, spec } = homes.get(home)!;
    const ownerId = m(spec.owner).id;
    await startHomeCheck(db, { ownerId, listingId, now });
    const [check] = await db
      .update(homeChecks)
      .set({ code: PHOTO_CODE })
      .where(eq(homeChecks.listingId, listingId))
      .returning({ id: homeChecks.id });
    const [pin] = await db
      .select({ latitude: listings.latitude, longitude: listings.longitude })
      .from(listings)
      .where(eq(listings.id, listingId));
    await submitHomeCheck(db, {
      ownerId,
      listingId,
      photos,
      // A degree of latitude is about 111 km.
      position: {
        latitude: pin!.latitude! / 1e5 + metres / 111_195,
        longitude: pin!.longitude! / 1e5,
      },
      now,
    });
    return check!.id;
  };
  const crowded = [...homes.keys()].filter((key) => key.startsWith("crowd"));
  for (const home of [
    "ana",
    "joao",
    "mira",
    "kenji",
    ...crowded.filter((_, i) => i % 3 === 0),
  ]) {
    const checkId = await send(home, at(-15), 20);
    await decideHomeCheck(db, {
      checkId,
      staffId: m("team").id,
      passed: true,
      now: at(-14),
    });
  }
  await db.execute(sql`
    update points_ledger set created_at = ${at(-14).toISOString()}::timestamptz
    where kind = 'home_bonus'
  `);
  await send("lena", at(-1, 7), 35);
}

async function report() {
  const { rows } = await db.execute<{ what: string; n: number }>(sql`
    select 'members' as what, count(*)::int as n from users
    union all select 'homes published', count(*)::int from listings where status = 'published'
    union all select 'photos of homes', count(*)::int from listing_photos
    union all select 'swaps', count(*)::int from exchanges
    union all select 'reviews public', count(*)::int from reviews where published_at is not null
    union all select 'messages', count(*)::int from messages
  `);
  console.log(rows.map((r) => `${r.n} ${r.what}`).join(", "));
  console.log(`\nSign in with any of these (password: ${PASSWORD}):`);
  const shown = [
    "ana",
    "joao",
    "sofia",
    "maya",
    "marco",
    "priya",
    "diego",
    "elena",
    "radu",
    "ioana",
    "pierre",
    "troll",
    "spam",
    "team",
    "leaving",
  ];
  for (const key of shown) {
    const member = m(key);
    console.log(`  ${member.email.padEnd(26)} ${member.name}`);
  }
  console.log("\nWho is who: packages/seed/README.md");
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
