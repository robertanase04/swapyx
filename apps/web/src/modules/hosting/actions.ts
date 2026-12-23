"use server";

import {
  createHome,
  DomainError,
  getOwnHome,
  orderPhotos,
  pauseHome,
  publishBlockers,
  publishHome,
  recordWifiTest,
  removeHome,
  removePhoto,
  setClosedDates,
  setPhotoRoom,
  startHomeCheck,
  updateHome,
  withdrawHomeCheck,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import {
  homeSectionSchemas,
  homeStartSchema,
  photoRoomSchema,
  PHOTOS_MAX,
  type HomeSection,
  type HomeStart,
  type PhotoRoom,
} from "@swapyx/validation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asMember, asStayingMember } from "@/modules/auth/server";
import { membershipIsRequired } from "@/modules/billing/server";
import { requireIdentity } from "@/modules/identity/server";
import { timeZoneAt, timeZoneOf } from "./cities";
import { photoStorage, removeFiles } from "./storage";

/** Anyone can call an action with anything, so every input is checked. */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new DomainError(
      "INVALID",
      result.error.issues[0]?.message ?? "Check the form and try again.",
    );
  }
  return result.data;
}

const id = z.uuid();

export async function startHome(
  input: HomeStart,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  let listingId = "";
  const result = await asMember(async (member) => {
    const values = parse(homeStartSchema, input);
    listingId = await createHome(getDb(), {
      ...values,
      ownerId: member.id,
      timeZone: await timeZoneAt(
        values.latitude,
        values.longitude,
        values.countryCode,
      ),
    });
  });
  return result.ok ? { ok: true, id: listingId } : result;
}

export async function saveSection<S extends HomeSection>(input: {
  listingId: string;
  version: number;
  section: S;
  values: z.input<(typeof homeSectionSchemas)[S]>;
}): Promise<ActionResult> {
  return asMember(async (member) => {
    const base = {
      ownerId: member.id,
      listingId: parse(id, input.listingId),
      version: parse(z.int(), input.version),
    };
    const db = getDb();
    const { values } = input;
    const section: HomeSection = parse(
      z.enum(["about", "place", "work", "comforts", "terms"]),
      input.section,
    );
    switch (section) {
      case "place": {
        const place = parse(homeSectionSchemas.place, values);
        return updateHome(db, {
          ...base,
          section,
          values: place,
          timeZone: await timeZoneOf(place),
        });
      }
      case "about":
        return updateHome(db, {
          ...base,
          section,
          values: parse(homeSectionSchemas.about, values),
        });
      case "work":
        return updateHome(db, {
          ...base,
          section,
          values: parse(homeSectionSchemas.work, values),
        });
      case "comforts":
        return updateHome(db, {
          ...base,
          section,
          values: parse(homeSectionSchemas.comforts, values),
        });
      case "terms":
        return updateHome(db, {
          ...base,
          section,
          values: parse(homeSectionSchemas.terms, values),
        });
    }
  });
}

export async function saveWifiTest(
  listingId: string,
  mbps: number,
): Promise<ActionResult> {
  return asMember((member) =>
    recordWifiTest(getDb(), {
      ownerId: member.id,
      listingId: parse(id, listingId),
      mbps: parse(z.int().min(1).max(10_000), mbps),
    }),
  );
}

export async function publish(listingId: string): Promise<ActionResult> {
  return asMember(async (member) => {
    await requireIdentity(member.id);
    await publishHome(getDb(), {
      ownerId: member.id,
      listingId: parse(id, listingId),
      photosRequired: photoStorage() !== null,
      membershipRequired: membershipIsRequired(),
    });
  });
}

export async function pause(listingId: string): Promise<ActionResult> {
  return asMember((member) =>
    pauseHome(getDb(), { ownerId: member.id, listingId: parse(id, listingId) }),
  );
}

export async function remove(listingId: string): Promise<ActionResult> {
  return asMember(async (member) => {
    const { files } = await removeHome(getDb(), {
      ownerId: member.id,
      listingId: parse(id, listingId),
    });
    await removeFiles(files);
  });
}

// ── Verifying the home ──────────────────────────────────────────────────

/** Gives the owner a code to take photos with. */
export async function startCheck(listingId: string): Promise<ActionResult> {
  return asStayingMember(async (member) => {
    const own = { ownerId: member.id, listingId: parse(id, listingId) };
    const db = getDb();
    const found = await getOwnHome(db, own);
    if (
      found &&
      publishBlockers(found.home, found.photos.length, {
        photosRequired: photoStorage() !== null,
      }).length > 0
    ) {
      throw new DomainError("INVALID", "Finish your listing first.");
    }
    await startHomeCheck(db, own);
  });
}

export async function withdrawCheck(listingId: string): Promise<ActionResult> {
  return asMember((member) =>
    withdrawHomeCheck(getDb(), {
      ownerId: member.id,
      listingId: parse(id, listingId),
    }),
  );
}

// ── Photos ──────────────────────────────────────────────────────────────

export async function reorderPhotos(
  listingId: string,
  photoIds: string[],
): Promise<ActionResult> {
  return asMember((member) =>
    orderPhotos(getDb(), {
      ownerId: member.id,
      listingId: parse(id, listingId),
      photoIds: parse(z.array(id).max(PHOTOS_MAX), photoIds),
    }),
  );
}

export async function labelPhoto(
  listingId: string,
  photoId: string,
  room: PhotoRoom | null,
): Promise<ActionResult> {
  return asMember((member) =>
    setPhotoRoom(getDb(), {
      ownerId: member.id,
      listingId: parse(id, listingId),
      photoId: parse(id, photoId),
      room: parse(photoRoomSchema, room),
    }),
  );
}

export async function deletePhoto(
  listingId: string,
  photoId: string,
): Promise<ActionResult> {
  return asMember(async (member) => {
    await removeFiles(
      await removePhoto(getDb(), {
        ownerId: member.id,
        listingId: parse(id, listingId),
        photoId: parse(id, photoId),
      }),
    );
  });
}

// ── Calendar ────────────────────────────────────────────────────────────

const datesSchema = z.object({
  listingId: id,
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  closed: z.boolean(),
});

export async function setDates(
  input: z.input<typeof datesSchema>,
): Promise<ActionResult> {
  return asMember((member) =>
    setClosedDates(getDb(), {
      ...parse(datesSchema, input),
      ownerId: member.id,
    }),
  );
}
