import "server-only";

import { createAuth, type Auth, type Mail } from "@swapyx/auth";
import { getDb } from "@swapyx/db";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";

const globalForAuth = globalThis as typeof globalThis & { swapyxAuth?: Auth };

function pair(id?: string, secret?: string) {
  return id && secret ? { clientId: id, clientSecret: secret } : undefined;
}

/** Until an e-mail provider is chosen, mails go to the server log. */
async function sendMail(mail: Mail) {
  if (process.env.NODE_ENV === "production") {
    console.warn(
      JSON.stringify({ event: "mail.not_sent", subject: mail.subject }),
    );
    return;
  }
  console.info(`\n── mail to ${mail.to}: ${mail.subject}\n${mail.text}\n`);
}

/** Built on first use, so pages that don't sign anyone in need no secrets. */
export function getAuth(): Auth {
  if (globalForAuth.swapyxAuth) return globalForAuth.swapyxAuth;

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET is not set. See apps/web/.env.example.",
    );
  }
  const env = process.env;
  globalForAuth.swapyxAuth = createAuth({
    db: getDb(),
    secret,
    baseURL:
      env.BETTER_AUTH_URL ??
      env.NEXT_PUBLIC_SITE_URL ??
      "http://localhost:3000",
    sendMail,
    social: {
      google: pair(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
      apple: pair(env.APPLE_CLIENT_ID, env.APPLE_CLIENT_SECRET),
      linkedin: pair(env.LINKEDIN_CLIENT_ID, env.LINKEDIN_CLIENT_SECRET),
    },
    plugins: [nextCookies()],
  });
  return globalForAuth.swapyxAuth;
}

/** The signed-in member on the server, or null. */
export async function getSession() {
  return getAuth().api.getSession({ headers: await headers() });
}
