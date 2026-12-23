import "server-only";

import { DomainError } from "@swapyx/core";
import { getDb, userProfiles } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  photoStorage,
  removeFiles,
  squarePhoto,
} from "@/modules/hosting/server";

/** Points the profile at a new picture and deletes the one before it. */
async function replace(memberId: string, url: string | null) {
  const old = await getDb().transaction(async (tx) => {
    const [profile] = await tx
      .select({ url: userProfiles.avatarUrl })
      .from(userProfiles)
      .where(eq(userProfiles.userId, memberId))
      .for("update");
    await tx
      .update(userProfiles)
      .set({ avatarUrl: url })
      .where(eq(userProfiles.userId, memberId));
    return profile?.url;
  });
  if (old) await removeFiles([old]);
}

export async function saveAvatar(
  memberId: string,
  file: Buffer,
): Promise<string> {
  const storage = photoStorage();
  if (!storage) throw new DomainError("INVALID", "Photos aren't open yet.");
  const picture = await squarePhoto(file);
  // A name of its own each time: browsers keep these files for a year.
  const url = await storage.save(`${randomUUID()}.webp`, picture, "members");
  try {
    await replace(memberId, url);
  } catch (error) {
    await removeFiles([url]);
    throw error;
  }
  return url;
}

export async function removeAvatar(memberId: string): Promise<null> {
  await replace(memberId, null);
  return null;
}
