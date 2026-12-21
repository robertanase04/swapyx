/**
 * Sample account data for designing the account area before auth and the
 * /api/v1/me endpoints exist. Everything here is invented.
 */

export const account = {
  displayName: "Ana",
  initials: "AM",
  tone: "#2743dd",
  bio: "Freelance designer from Cluj. I keep a tidy home, a good desk and a long list of cafés to share.",
  work: "Freelance designer",
  languages: ["Romanian", "English", "French"],
  wantsToVisit: ["Lisbon", "Tbilisi", "Cape Town"],
  memberSince: "October 2026",
  private: {
    legalName: "Ana Maria Mureșan",
    email: "ana@example.com",
    phone: "+40 7•• ••• 482",
    birthDate: "14 May 1994",
    address: "Str. Memorandumului, Cluj-Napoca, Romania",
    emergencyContact: null as string | null,
  },
};

export const verificationSteps = [
  {
    id: "email",
    label: "Email address",
    detail: "ana@example.com",
    status: "verified",
  },
  {
    id: "phone",
    label: "Phone number",
    detail: "Confirmed by SMS",
    status: "verified",
  },
  {
    id: "identity",
    label: "Government ID",
    detail:
      "Passport, ID card or driving licence. About 3 minutes with your phone camera.",
    status: "todo",
  },
  {
    id: "address",
    label: "Proof of address",
    detail: "A bill or bank statement from the last 6 months, in your name.",
    status: "locked",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    detail: "Optional. Shows your work on your profile.",
    status: "optional",
  },
] as const;

export type VerificationStatus = (typeof verificationSteps)[number]["status"];

export const security = {
  passwordChanged: "3 months ago",
  passkeys: [] as { name: string; added: string }[],
  twoFactor: false,
  connected: [
    { provider: "Google", account: "ana@example.com", connected: true },
    { provider: "Apple", account: null, connected: false },
  ],
  sessions: [
    {
      id: "s1",
      device: "Chrome on macOS",
      kind: "desktop" as const,
      place: "Cluj-Napoca, Romania",
      lastActive: "Active now",
      current: true,
    },
    {
      id: "s2",
      device: "Swapyx app on iPhone",
      kind: "phone" as const,
      place: "Cluj-Napoca, Romania",
      lastActive: "2 hours ago",
      current: false,
    },
    {
      id: "s3",
      device: "Firefox on Windows",
      kind: "desktop" as const,
      place: "Bucharest, Romania",
      lastActive: "12 days ago",
      current: false,
    },
  ],
  activity: [
    {
      event: "Signed in",
      detail: "Chrome on macOS · Cluj-Napoca",
      when: "Today, 08:41",
      alert: false,
    },
    {
      event: "New device",
      detail: "Swapyx app on iPhone · Cluj-Napoca",
      when: "Yesterday, 19:02",
      alert: true,
    },
    {
      event: "Password changed",
      detail: "Chrome on macOS",
      when: "12 Sep 2026",
      alert: false,
    },
    {
      event: "Failed sign-in",
      detail: "Unknown browser · Frankfurt, Germany",
      when: "3 Sep 2026",
      alert: true,
    },
  ],
};

export type LedgerEntry = {
  id: string;
  label: string;
  detail: string;
  amount: number;
  date: string;
  kind: "earned" | "spent" | "bonus";
};

export const wallet = {
  total: 1240,
  held: [{ label: "Berlin, 6 – 27 Jul 2027", amount: 1155 }],
  expiringSoon: 0,
  ledger: [
    {
      id: "l1",
      label: "Hosted Mira from Berlin",
      detail: "14 nights",
      amount: 700,
      date: "28 Nov 2026",
      kind: "earned",
    },
    {
      id: "l2",
      label: "Welcome bonus",
      detail: "Completed your home",
      amount: 250,
      date: "21 Oct 2026",
      kind: "bonus",
    },
    {
      id: "l3",
      label: "Stayed in Canggu",
      detail: "8 nights with Wayan",
      amount: -320,
      date: "18 Sep 2026",
      kind: "spent",
    },
    {
      id: "l4",
      label: "Hosted Tom from Melbourne",
      detail: "12 nights + 10 for a review",
      amount: 610,
      date: "30 Aug 2026",
      kind: "earned",
    },
  ] satisfies LedgerEntry[],
  plan: { name: "Free", renews: null as string | null },
  packs: [
    { points: 500, price: "€19" },
    { points: 1200, price: "€39", note: "Most chosen" },
    { points: 3000, price: "€89" },
  ],
  cards: [] as { brand: string; last4: string; expires: string }[],
  invoices: [] as { id: string; date: string; amount: string }[],
};

export type HistoryItem = {
  id: string;
  role: "host" | "guest";
  title: string;
  place: string;
  dates: string;
  nights: number;
  points: number | null;
  year: number;
  coverId: string;
  /** A swap of homes, or a stay paid in points. */
  kind: "reciprocal" | "points";
  other: { name: string; initials: string; tone: string };
  reviewGiven: boolean;
  /** Stars they gave, once both reviews are public. */
  reviewReceived: number | null;
  /** While reviews can still be written: when that ends, and whether the
   *  other member has already written theirs (still hidden). */
  reviewWindow: { closesOn: string; theirsWritten: boolean } | null;
};

export const history: HistoryItem[] = [
  {
    id: "h3",
    role: "host",
    title: "Hosted Tom",
    place: "Your home in Cluj-Napoca",
    dates: "7 – 20 Dec 2026",
    nights: 13,
    points: 650,
    year: 2026,
    coverId: "lisbon-alfama",
    kind: "points",
    other: { name: "Tom", initials: "TR", tone: "#7a4fd6" },
    reviewGiven: false,
    reviewReceived: null,
    reviewWindow: { closesOn: "3 Jan 2027", theirsWritten: true },
  },
  {
    id: "h1",
    role: "host",
    title: "Hosted Mira",
    place: "Your home in Cluj-Napoca",
    dates: "14 – 28 Nov 2026",
    nights: 14,
    points: 700,
    year: 2026,
    coverId: "berlin-kreuzberg",
    kind: "points",
    other: { name: "Mira", initials: "MK", tone: "#2c6e5c" },
    reviewGiven: true,
    reviewReceived: 5,
    reviewWindow: null,
  },
  {
    id: "h2",
    role: "guest",
    title: "Stayed with Wayan",
    place: "Canggu, Indonesia",
    dates: "10 – 18 Sep 2026",
    nights: 8,
    points: -320,
    year: 2026,
    coverId: "canggu-villa",
    kind: "points",
    other: { name: "Wayan", initials: "WS", tone: "#b25c1d" },
    reviewGiven: true,
    reviewReceived: 5,
    reviewWindow: null,
  },
];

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

export type Channel = "email" | "push" | "sms";
export const channels: { id: Channel; label: string }[] = [
  { id: "email", label: "Email" },
  { id: "push", label: "Push" },
  { id: "sms", label: "SMS" },
];

export const notificationDefaults: Record<string, Channel[]> = {
  swap_requests: ["email", "push", "sms"],
  messages: ["email", "push"],
  trip_reminders: ["email", "push", "sms"],
  matches: ["email", "push"],
  reviews: ["email"],
  points: ["email"],
  news: [],
};
