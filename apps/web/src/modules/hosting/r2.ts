import "server-only";

import { AwsClient } from "aws4fetch";

/**
 * A public Cloudflare R2 bucket, reached over its S3 interface. The bucket
 * is in R2's EU jurisdiction, which keeps the files stored in the EU and
 * puts ".eu." in the address. A bucket made without it isn't found there.
 */
export type R2Settings = {
  accountId: string;
  bucket: string;
  /** Where visitors load the files, such as https://photos.swapyx.com. */
  publicUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
};

/** The settings, or null unless every one of them is there. */
export function r2Settings(env = process.env): R2Settings | null {
  const accountId = env.R2_ACCOUNT_ID;
  const bucket = env.R2_BUCKET;
  const publicUrl = env.R2_PUBLIC_URL?.replace(/\/+$/, "");
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  return accountId && bucket && publicUrl && accessKeyId && secretAccessKey
    ? { accountId, bucket, publicUrl, accessKeyId, secretAccessKey }
    : null;
}

/** Tries for an answer that may pass, such as "slow down". */
const ATTEMPTS = 3;

export function r2Bucket(settings: R2Settings, endpoint?: string) {
  const { accountId, bucket, publicUrl, accessKeyId, secretAccessKey } =
    settings;
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "auto",
  });
  const base = `${endpoint ?? `https://${accountId}.eu.r2.cloudflarestorage.com`}/${bucket}/`;

  /**
   * Signs here but sends with a plain fetch. Next's fetch turns the body of
   * a ready-made Request, which client.fetch() uses, into a stream. A stream
   * has no Content-Length, and R2 refuses an upload without one.
   */
  async function send(
    method: "PUT" | "DELETE",
    key: string,
    init: {
      body?: Uint8Array<ArrayBuffer>;
      headers?: Record<string, string>;
    } = {},
  ) {
    const signal = AbortSignal.timeout(20_000);
    for (let attempt = 1; ; attempt++) {
      const { url, headers } = await client.sign(base + key, {
        ...init,
        method,
      });
      const response = await fetch(url, {
        method,
        headers,
        body: init.body,
        signal,
      });
      if (response.ok) return;
      const passing = response.status >= 500 || response.status === 429;
      if (passing && attempt < ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
        continue;
      }
      throw new Error(
        `R2 answered ${response.status} to ${method} ${key}: ${(await response.text()).slice(0, 300)}`,
      );
    }
  }

  return {
    async put(
      key: string,
      body: Uint8Array<ArrayBuffer>,
      headers: Record<string, string>,
    ): Promise<string> {
      await send("PUT", key, { body, headers });
      return `${publicUrl}/${key}`;
    },
    /** Skips addresses that aren't in this bucket, such as older ones. */
    async remove(urls: string[]): Promise<void> {
      const keys = urls
        .filter((url) => url.startsWith(`${publicUrl}/`))
        .map((url) => url.slice(publicUrl.length + 1));
      await Promise.all(keys.map((key) => send("DELETE", key)));
    },
  };
}
