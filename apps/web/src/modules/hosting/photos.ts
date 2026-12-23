import "server-only";

import {
  addPhoto,
  checkPhotoRoom,
  DomainError,
  type HomePhoto,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { photoStorage, removeFiles } from "./storage";

const LONG_SIDE_MIN = 800;

const unreadable = () =>
  new DomainError(
    "INVALID",
    "We couldn't read this picture. Use a JPEG, PNG or WebP file.",
  );

/**
 * Turns an upload into the two sizes the app shows. Drawing the picture
 * again is also what makes it safe: whatever else the file carried (GPS
 * position, camera details, a disguised script) isn't in the result.
 */
async function resize(input: Buffer) {
  try {
    const image = sharp(input, { limitInputPixels: 60_000_000 }).autoOrient();
    const large = await image
      .clone()
      .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    const card = await image
      .clone()
      .resize(900, 900, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
    return { large, card };
  } catch {
    throw unreadable();
  }
}

/**
 * A photo of a home check, for the database: big enough to read the code,
 * and without what the camera added, such as the GPS position.
 */
export async function cleanCheckPhoto(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input, { limitInputPixels: 60_000_000 })
      .autoOrient()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
  } catch {
    throw unreadable();
  }
}

/** A square picture of a member, cut around what stands out in it. */
export async function squarePhoto(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input, { limitInputPixels: 60_000_000 })
      .autoOrient()
      .resize(512, 512, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw unreadable();
  }
}

export async function storePhoto(input: {
  ownerId: string;
  listingId: string;
  file: Buffer;
}): Promise<HomePhoto> {
  const storage = photoStorage();
  if (!storage) throw new DomainError("INVALID", "Photos aren't open yet.");
  const db = getDb();
  const { ownerId, listingId } = input;
  await checkPhotoRoom(db, { ownerId, listingId });

  const { large, card } = await resize(input.file);
  const { width, height } = large.info;
  if (Math.max(width, height) < LONG_SIDE_MIN) {
    throw new DomainError(
      "INVALID",
      `This picture is too small. Use one at least ${LONG_SIDE_MIN} pixels wide.`,
    );
  }

  const name = randomUUID();
  const saved = await Promise.allSettled([
    storage.save(`${name}-large.webp`, large.data),
    storage.save(`${name}-card.webp`, card),
  ]);
  const urls = saved.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  try {
    const failed = saved.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    return await addPhoto(db, {
      ownerId,
      listingId,
      largeUrl: urls[0]!,
      cardUrl: urls[1]!,
      width,
      height,
    });
  } catch (error) {
    await removeFiles(urls);
    throw error;
  }
}
