import "server-only";

import type { Mail } from "@swapyx/auth";
import { cookies } from "next/headers";
import { z } from "zod";
import { emailIsSimulated } from "@/lib/email-mode";
import { siteUrl } from "@/lib/site-url";

/**
 * The newest sign-up e-mail, kept in the browser that asked for it while
 * e-mails are simulated (see lib/email-mode.ts). The link inside is the
 * real one, so confirming works exactly as it will from a real inbox.
 */
const COOKIE = "swapyx.test_inbox";

const testMail = z.object({
  kind: z.enum(["confirm_email", "account_exists"]),
  to: z.string(),
  subject: z.string(),
  link: z.string(),
});
export type TestMail = z.infer<typeof testMail>;

/**
 * Password resets and sign-in codes are never kept: those open an account
 * that already exists, whoever asks for them.
 */
export async function keepInTestInbox(mail: Mail): Promise<void> {
  if (!emailIsSimulated()) return;
  const kept = testMail.safeParse({
    ...mail,
    link: mail.text.match(/https?:\/\/\S+/)?.[0],
  });
  if (!kept.success) return;
  (await cookies()).set(COOKIE, JSON.stringify(kept.data), {
    httpOnly: true,
    sameSite: "lax",
    secure: siteUrl().startsWith("https://"),
    path: "/verify-email",
    maxAge: 60 * 60,
  });
}

export async function readTestInbox(): Promise<TestMail | null> {
  if (!emailIsSimulated()) return null;
  try {
    const value = (await cookies()).get(COOKIE)?.value;
    const mail = testMail.parse(JSON.parse(value ?? ""));
    return mail.link.startsWith(`${siteUrl()}/`) ? mail : null;
  } catch {
    return null;
  }
}
