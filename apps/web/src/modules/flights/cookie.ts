/** Listed in modules/legal/cookies.ts, which the Cookie Policy prints. */
export const AIRPORT_COOKIE = "swapyx.airport";

export const airportCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 365 * 24 * 60 * 60,
} as const;
