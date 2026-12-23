/** Also the keys of their texts: "points" and "pointsHint". */
export const notificationCategories = [
  "swap_requests",
  "messages",
  "trip_reminders",
  "matches",
  "reviews",
  "points",
  "news",
] as const;
export const channels = ["email", "push", "sms"] as const;

export type Category = (typeof notificationCategories)[number];
export type Channel = (typeof channels)[number];

/** Used until the member changes a switch. E-mail matches EMAIL_DEFAULTS
 *  in @swapyx/notifications. */
export const notificationDefaults: Record<Category, Channel[]> = {
  swap_requests: ["email", "push", "sms"],
  messages: ["email", "push"],
  trip_reminders: ["email", "push", "sms"],
  matches: ["email", "push"],
  reviews: ["email"],
  points: ["email"],
  news: [],
};
