import "server-only";

import { getDb } from "@swapyx/db";
import {
  sendTemplate,
  transportFromEnv,
  type MailContext,
} from "@swapyx/notifications";
import { randomUUID } from "node:crypto";

const globalForMail = globalThis as typeof globalThis & {
  swapyxMail?: MailContext;
};

export function siteUrl(): string {
  return (
    process.env.BETTER_AUTH_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  );
}

/**
 * Everything that sends e-mail shares this. EMAIL_PROVIDER picks the
 * transport; until a provider is chosen it is "log", which prints e-mails
 * to the server log and keeps them for the dev mailbox (/dev/emails).
 */
export function getMailContext(): MailContext {
  if (globalForMail.swapyxMail) return globalForMail.swapyxMail;
  const env = process.env;
  const secret = env.NOTIFICATIONS_SECRET ?? env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET (or NOTIFICATIONS_SECRET) is not set. See apps/web/.env.example.",
    );
  }
  globalForMail.swapyxMail = {
    db: getDb(),
    transport: transportFromEnv(env),
    baseUrl: siteUrl(),
    secret,
    from: env.EMAIL_FROM ?? "Swapyx <hello@swapyx.com>",
    keepBodies:
      env.NODE_ENV !== "production" || env.EMAIL_KEEP_BODIES === "true",
  };
  return globalForMail.swapyxMail;
}

/** For @swapyx/auth: sign-in codes, verification and reset links. */
export async function sendAccountMail(mail: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  await sendTemplate(getMailContext(), {
    dedupeKey: `account:${randomUUID()}`,
    to: { email: mail.to },
    template: "account_email",
    data: { subject: mail.subject, text: mail.text },
  });
}
