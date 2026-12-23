import "server-only";

import type { Mail } from "@swapyx/auth";
import { processOutbox } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import {
  handleEvent,
  renderTemplate,
  sendTemplate,
  transportFromEnv,
  wordsIn,
  type MailContext,
} from "@swapyx/notifications";
import { getLocale, getTranslations } from "next-intl/server";
import { randomUUID } from "node:crypto";
import { siteUrl } from "@/lib/site-url";
import { deviceName } from "@/modules/account/server";
import { operator } from "@/modules/legal";
import { keepInTestInbox, type TestMail } from "./test-inbox";

export { readTestInbox, type TestMail } from "./test-inbox";

const globalForMail = globalThis as typeof globalThis & {
  swapyxMail?: MailContext;
};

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
    operatorEmail: env.OPERATOR_EMAIL || operator.email,
    keepBodies:
      env.NODE_ENV !== "production" || env.EMAIL_KEEP_BODIES === "true",
  };
  return globalForMail.swapyxMail;
}

/** For @swapyx/auth: codes, links and what changed about signing in. */
export async function sendAccountMail(mail: Mail): Promise<void> {
  await keepInTestInbox(mail);
  await sendTemplate(getMailContext(), {
    dedupeKey: `account:${randomUUID()}`,
    to: { email: mail.to, locale: await getLocale() },
    template: "account_email",
    data:
      mail.kind === "new_device"
        ? {
            kind: mail.kind,
            link: mail.link,
            device: deviceName(
              mail.userAgent,
              await getTranslations("security"),
            ).name,
          }
        : mail,
  });
}

/** What such an e-mail says in the inbox list, for the test inbox. */
export async function accountMailSubject(mail: TestMail): Promise<string> {
  const words = wordsIn(await getLocale());
  return renderTemplate("account_email", mail, String, words).subject;
}

/** Sends the queued e-mails now, for one that can't wait for the scheduled
 *  jobs. Never throws: those jobs try again. */
export async function deliverMail(): Promise<void> {
  try {
    const context = getMailContext();
    await processOutbox(context.db, (event) => handleEvent(context, event));
  } catch (error) {
    console.error("Could not send queued e-mails", error);
  }
}
