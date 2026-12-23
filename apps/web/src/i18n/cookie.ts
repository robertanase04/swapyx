/** Listed in the Cookie Policy: packages/i18n/pages/<language>/cookies.md. */
export const LOCALE_COOKIE = "swapyx.locale";

export const localeCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 365 * 24 * 60 * 60,
} as const;
