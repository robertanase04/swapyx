import "server-only";

import { del, put } from "@vercel/blob";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Where home photos live. On Vercel: a public Blob store, whose variables
 * Vercel adds when the store is connected to the project. On a developer's
 * machine without one: files in .data/photos, served by /dev/photos.
 * Anywhere else photos are off, and homes keep their illustrated cover.
 */

type Storage = {
  save(name: string, body: Buffer): Promise<string>;
  remove(urls: string[]): Promise<void>;
};

const YEAR = 365 * 24 * 60 * 60;

const blob: Storage = {
  async save(name, body) {
    const { url } = await put(`homes/${name}`, body, {
      access: "public",
      contentType: "image/webp",
      // Names are random and files never change.
      cacheControlMaxAge: YEAR,
    });
    return url;
  },
  remove: (urls) => del(urls),
};

const LOCAL_PREFIX = "/dev/photos/";
export const localPhotoPath = (name: string) =>
  path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "../../.data/photos",
    path.basename(name),
  );

const local: Storage = {
  async save(name, body) {
    const file = localPhotoPath(name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
    return LOCAL_PREFIX + name;
  },
  async remove(urls) {
    for (const url of urls) {
      if (url.startsWith(LOCAL_PREFIX)) {
        await rm(localPhotoPath(url), { force: true });
      }
    }
  },
};

export function photoStorage(): Storage | null {
  const { BLOB_READ_WRITE_TOKEN, BLOB_STORE_ID, NODE_ENV } = process.env;
  if (BLOB_READ_WRITE_TOKEN || BLOB_STORE_ID) return blob;
  return NODE_ENV === "production" ? null : local;
}

/** A file left behind costs little; a failed delete must not fail the
 *  change it belongs to, which is already saved. */
export async function removeFiles(urls: string[]): Promise<void> {
  if (!urls.length) return;
  try {
    await photoStorage()?.remove(urls);
  } catch (error) {
    console.error("Could not delete photo files", urls, error);
  }
}
