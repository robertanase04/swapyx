/** Listed in modules/legal/cookies.ts, which the Cookie Policy prints. */
export const LOCALE_COOKIE = "swapyx.locale";

export const localeCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 365 * 24 * 60 * 60,
} as const;
