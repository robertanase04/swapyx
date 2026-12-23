import "server-only";

import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { r2Bucket, r2Settings } from "./r2";

/**
 * Where photos of homes and members live. Online: a public Cloudflare R2 bucket, on once
 * all the R2_ variables are set. On a developer's machine without them:
 * files in .data/photos, served by /dev/photos.
 * Anywhere else photos are off, and homes keep their illustrated cover.
 */

type Storage = {
  save(
    name: string,
    body: Buffer,
    folder?: "homes" | "members",
  ): Promise<string>;
  remove(urls: string[]): Promise<void>;
};

const YEAR = 365 * 24 * 60 * 60;

function r2(bucket: ReturnType<typeof r2Bucket>): Storage {
  return {
    save: (name, body, folder = "homes") =>
      bucket.put(`${folder}/${name}`, new Uint8Array(body), {
        "Content-Type": "image/webp",
        // Names are random and files never change.
        "Cache-Control": `public, max-age=${YEAR}, immutable`,
      }),
    remove: bucket.remove,
  };
}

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
  const settings = r2Settings();
  if (settings) return r2(r2Bucket(settings));
  return process.env.NODE_ENV === "production" ? null : local;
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
