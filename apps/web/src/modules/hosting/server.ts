import "server-only";

import {
  comparePoints,
  getOwnHome,
  homeCalendar,
  publishBlockers,
  toDateString,
  type OwnHome,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { WORK_AMENITIES } from "@swapyx/validation";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { Member } from "@/modules/account";
import { requireMember } from "@/modules/auth/server";
import type { ListingSummary } from "@/modules/search";
import type { EditorPhoto, EditorSection, HomeProgress } from "./sections";
import { photoStorage } from "./storage";

export { cityFor, largestCity, searchCities } from "./cities";
export { storePhoto } from "./photos";
export { localPhotoPath } from "./storage";

export const photosEnabled = () => photoStorage() !== null;

/** How far ahead a home's calendar goes. */
const CALENDAR_MONTHS = 18;

/**
 * The home being edited, for its owner; anyone else gets "not found".
 * Read once per request, however many parts of the page ask.
 */
export const getEditor = cache(async (listingId: string) => {
  const member = await requireMember(`/homes/${listingId}/edit`);
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) notFound();
  const own = await getOwnHome(getDb(), { ownerId: member.id, listingId });
  if (!own || own.home.status === "archived") notFound();
  const { home } = own;
  const photos: EditorPhoto[] = own.photos.map(toEditorPhoto);

  const blockers = publishBlockers(home, photos.length, {
    photosRequired: photosEnabled() && home.publishedAt === null,
  });
  const comforts = home.amenities.filter(
    (word) => !(WORK_AMENITIES as readonly string[]).includes(word),
  );
  const blocked = new Set<EditorSection>(blockers.map((item) => item.section));
  const progress: HomeProgress = {
    about: blocked.has("about") ? "todo" : "done",
    place: blocked.has("place") ? "todo" : "done",
    photos: blocked.has("photos")
      ? "todo"
      : photos.length
        ? "done"
        : "optional",
    work: home.wifiMbps !== null || home.hasWorkspace ? "done" : "optional",
    comforts: comforts.length || home.houseRules.length ? "done" : "optional",
    // Both start with values that work, so there is nothing to miss.
    terms: "done",
    calendar: "done",
  };
  return { member, home, photos, blockers, progress };
});

export const toEditorPhoto = (photo: {
  id: string;
  cardUrl: string;
  room: string | null;
}): EditorPhoto => ({
  id: photo.id,
  url: photo.cardUrl,
  room: photo.room as EditorPhoto["room"],
});

/** The home as a card in search results, before it is in them. */
export function previewCard(
  home: OwnHome,
  member: Member,
  photoUrl: string | undefined,
): ListingSummary {
  return {
    ...home,
    title: home.title || "Your title goes here",
    photoUrl: photoUrl ?? null,
    lat: null,
    lng: null,
    distanceKm: null,
    host: {
      id: member.id,
      displayName: member.name,
      avatarUrl: null,
      verified: false,
      wantsToVisit: [],
    },
    wantsViewerCity: false,
  };
}

export async function getCalendar(ownerId: string, listingId: string) {
  const today = toDateString(new Date());
  const [year, month] = today.split("-").map(Number) as [number, number];
  const months = Array.from({ length: CALENDAR_MONTHS }, (_, i) =>
    toDateString(new Date(Date.UTC(year, month - 1 + i, 1))).slice(0, 7),
  );
  const to = toDateString(
    new Date(Date.UTC(year, month - 1 + CALENDAR_MONTHS, 1)),
  );
  const entries = await homeCalendar(getDb(), {
    ownerId,
    listingId,
    from: `${months[0]}-01`,
    to,
  });
  return { today, months, entries };
}

export function getPointsComparison(home: Parameters<typeof comparePoints>[1]) {
  return comparePoints(getDb(), home);
}
