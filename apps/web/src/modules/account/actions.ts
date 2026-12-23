"use server";

import {
  closeAccount,
  DomainError,
  refuseContactInfo,
  reopenAccount,
} from "@swapyx/core";
import {
  getDb,
  notificationPreferences,
  securityEvents,
  sessions,
  userPreferences,
  userPrivate,
  userProfiles,
} from "@swapyx/db";
import { and, eq } from "drizzle-orm";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { isTimeZone, visitorTimeZone } from "@/lib/time-zone";
import { asMember, getAuth } from "@/modules/auth/server";
import {
  settleClosedSubscriptions,
  settleRefunds,
} from "@/modules/billing/server";
import {
  channels,
  notificationCategories,
  type Category,
  type Channel,
} from "./notifications";
import {
  preferenceOptions,
  type ChoicePreference,
  type SwitchPreference,
} from "./preferences";

function check<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new DomainError(
      "INVALID",
      result.error.issues[0]?.message ?? "Check this and try again.",
    );
  }
  return result.data;
}

// ── Profile ─────────────────────────────────────────────────────────────

const text = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters.`);
const orNull = (value: string) => value || null;
const list = z
  .string()
  .transform((value) => [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ])
  .pipe(
    z
      .array(z.string().max(60, "One of these is too long."))
      .max(20, "Use at most 20."),
  );

const profileFields = {
  displayName: text(50).min(1, "Your name can't be empty."),
  work: text(80).transform(orNull),
  bio: text(1000).transform(orNull),
  languages: list,
  wantsToVisit: list,
};
const personalFields = {
  legalName: text(120).transform(orNull),
  phone: text(30)
    .regex(/^(\+[\d ]{7,})?$/, "Start with + and the country code.")
    .transform(orNull),
  birthDate: z
    .union([z.literal(""), z.iso.date("Use a real date.")])
    .transform(orNull),
};

export type ProfileField = keyof typeof profileFields;
export type PersonalField = keyof typeof personalFields;

export async function saveProfileField(
  field: ProfileField,
  value: string,
): Promise<ActionResult> {
  return asMember(async (member) => {
    const name = check(z.enum(Object.keys(profileFields)), field);
    const schema: z.ZodType = profileFields[name as ProfileField];
    const saved = check(schema, value);
    refuseContactInfo([saved].flat() as (string | null)[]);
    await getDb()
      .update(userProfiles)
      .set({ [name]: saved })
      .where(eq(userProfiles.userId, member.id));
  });
}

/**
 * Several profile fields at once, for the first steps after joining. The
 * browser's time zone replaces our default, never a choice already made.
 */
export async function saveIntroduction(
  changes: Partial<Record<ProfileField, string>>,
  browserTimeZone?: string,
): Promise<ActionResult> {
  return asMember(async (member) => {
    const fields = check(z.object(profileFields).partial(), changes);
    if (Object.keys(fields).length > 0) {
      refuseContactInfo(Object.values(fields).flat());
      await getDb()
        .update(userProfiles)
        .set(fields)
        .where(eq(userProfiles.userId, member.id));
    }
    const zone = timeZone.safeParse(browserTimeZone);
    if (zone.success) {
      await getDb()
        .insert(userPreferences)
        .values({
          userId: member.id,
          timeZone: zone.data,
          locale: await getLocale(),
        })
        .onConflictDoNothing();
    }
  });
}

export async function savePersonalField(
  field: PersonalField,
  value: string,
): Promise<ActionResult> {
  return asMember(async (member) => {
    const name = check(z.enum(Object.keys(personalFields)), field);
    const schema: z.ZodType = personalFields[name as PersonalField];
    const change = {
      [name]: check(schema, value),
      // A new number has to be confirmed again.
      ...(name === "phone" && { phoneVerified: false }),
    };
    await getDb()
      .insert(userPrivate)
      .values({ userId: member.id, ...change })
      .onConflictDoUpdate({ target: userPrivate.userId, set: change });
  });
}

// ── Preferences ─────────────────────────────────────────────────────────

const timeZone = z
  .string()
  .refine(isTimeZone, "Pick a time zone from the list.");

async function savePreference(
  userId: string,
  change: Partial<typeof userPreferences.$inferInsert>,
) {
  await getDb()
    .insert(userPreferences)
    // A first row keeps the language they are reading and the time where
    // they are, not the defaults.
    .values({
      locale: await getLocale(),
      timeZone: await visitorTimeZone(),
      ...change,
      userId,
    })
    .onConflictDoUpdate({ target: userPreferences.userId, set: change });
}

export async function saveChoice(
  name: ChoicePreference,
  value: string,
): Promise<ActionResult> {
  return asMember(async (member) => {
    if (name === "timeZone") {
      return savePreference(member.id, { timeZone: check(timeZone, value) });
    }
    const options = Object.hasOwn(preferenceOptions, name)
      ? preferenceOptions[name]
      : [];
    if (!options.some((option) => option.value === value)) {
      throw new DomainError("INVALID", "Pick one from the list.");
    }
    await savePreference(member.id, {
      [name]: name === "minStayWeeks" ? Number(value) : value,
    });
  });
}

const switches = z.enum([
  "verifiedOnlyRequests",
  "profileInSearchEngines",
  "readReceipts",
]);

export async function saveSwitch(
  name: SwitchPreference,
  on: boolean,
): Promise<ActionResult> {
  return asMember((member) =>
    savePreference(member.id, {
      [check(switches, name)]: check(z.boolean(), on),
    }),
  );
}

export async function saveNotification(
  category: Category,
  channel: Channel,
  on: boolean,
): Promise<ActionResult> {
  return asMember(async (member) => {
    const enabled = check(z.boolean(), on);
    await getDb()
      .insert(notificationPreferences)
      .values({
        userId: member.id,
        category: check(z.enum(notificationCategories), category),
        channel: check(z.enum(channels), channel),
        enabled,
      })
      .onConflictDoUpdate({
        target: [
          notificationPreferences.userId,
          notificationPreferences.category,
          notificationPreferences.channel,
        ],
        set: { enabled },
      });
  });
}

// ── Devices ─────────────────────────────────────────────────────────────

export async function signOutDevice(sessionId: string): Promise<ActionResult> {
  return asMember(async (member) => {
    const db = getDb();
    const [session] = await db
      .select({ token: sessions.token, userAgent: sessions.userAgent })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, check(z.uuid(), sessionId)),
          eq(sessions.userId, member.id),
        ),
      );
    if (!session) return; // Already signed out.
    await getAuth().api.revokeSession({
      headers: await headers(),
      body: { token: session.token },
    });
    await db.insert(securityEvents).values({
      userId: member.id,
      type: "session_revoked",
      userAgent: session.userAgent,
    });
  });
}

export async function signOutOtherDevices(): Promise<ActionResult> {
  return asMember(async (member) => {
    await getAuth().api.revokeOtherSessions({ headers: await headers() });
    await getDb()
      .insert(securityEvents)
      .values({ userId: member.id, type: "session_revoked" });
  });
}

// ── Closing the account ─────────────────────────────────────────────────

export async function startClosing(): Promise<ActionResult> {
  return asMember(async (member) => {
    await closeAccount(getDb(), {
      userId: member.id,
      userAgent: (await headers()).get("user-agent"),
    });
    // Before the page is drawn again, so that it shows the end of the plan.
    await settleClosedSubscriptions(member.id);
    after(settleRefunds);
  });
}

export async function keepAccount(): Promise<ActionResult> {
  return asMember(async (member) =>
    reopenAccount(getDb(), {
      userId: member.id,
      userAgent: (await headers()).get("user-agent"),
    }),
  );
}
