/**
 * Every cookie and browser storage item Swapyx sets. The Cookie Policy is
 * rendered from this list, so add an entry here in the same change that
 * adds a cookie. All are strictly necessary today, which is why there is
 * no consent banner: ePrivacy (Law 506/2004 art. 4(5) in Romania) exempts
 * them. The first non-essential entry must come with a consent banner.
 */
export type CookieEntry = {
  name: string;
  purpose: string;
  duration: string;
  kind: "cookie" | "local storage" | "session storage";
  category: "strictly necessary" | "preferences" | "analytics" | "marketing";
  setBy: "Swapyx";
};

export const cookieInventory: CookieEntry[] = [
  {
    name: "swapyx.session_token",
    purpose: "Keeps you signed in. Holds a random token, not your password.",
    duration: "30 days, renewed while you use Swapyx",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.dont_remember",
    purpose:
      "Set when you sign in without “remember me”, so the session ends when you close the browser.",
    duration: "Until you close the browser",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.two_factor",
    purpose:
      "Remembers, for a few minutes, that you entered your password and still need your two-step code.",
    duration: "10 minutes",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.state, swapyx.oauth_state",
    purpose:
      "Protects sign-in with Google, Apple or LinkedIn from forged requests.",
    duration: "10 minutes",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.better-auth-passkey",
    purpose: "Holds the one-time challenge while you use a passkey.",
    duration: "5 minutes",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.locale",
    purpose: "Remembers the language you picked for the site.",
    duration: "1 year",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.airport",
    purpose:
      "Remembers the airport you picked for flight suggestions. Set only when you pick one.",
    duration: "1 year",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.confirm_email",
    purpose:
      "Remembers the address you signed up with while you confirm it, so we can show it and send the link again.",
    duration: "Until you close the tab",
    kind: "session storage",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
  {
    name: "swapyx.test_inbox",
    purpose:
      "Only on our test version, where emails aren't sent: holds the confirmation email so it can be shown on screen.",
    duration: "1 hour",
    kind: "cookie",
    category: "strictly necessary",
    setBy: "Swapyx",
  },
];
