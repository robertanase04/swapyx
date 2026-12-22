export const notificationCategories = [
  {
    id: "swap_requests",
    label: "Swap requests",
    detail: "New requests, answers and date changes",
  },
  { id: "messages", label: "Messages", detail: "When someone writes to you" },
  {
    id: "trip_reminders",
    label: "Trip reminders",
    detail: "Check-in details and key handover",
  },
  {
    id: "matches",
    label: "New matches",
    detail: "Homes that want your city, and saved searches",
  },
  {
    id: "reviews",
    label: "Reviews",
    detail: "Reminders to review, and new reviews of you",
  },
  {
    id: "points",
    label: "Points",
    detail: "Points earned, spent or about to expire",
  },
  {
    id: "news",
    label: "News and offers",
    detail: "Product updates, a few times a year",
  },
] as const;

export type Category = (typeof notificationCategories)[number]["id"];
export type Channel = "email" | "push" | "sms";
export const channels: { id: Channel; label: string }[] = [
  { id: "email", label: "Email" },
  { id: "push", label: "Push" },
  { id: "sms", label: "SMS" },
];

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
