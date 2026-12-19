export type WindowShape = "square" | "arch" | "round" | "wide";
export type Skyline = "roofs" | "hills" | "palms" | "towers" | "sea";

/** Colours and shapes for a home's illustrated cover. */
export type CoverScene = {
  window: WindowShape;
  skyline: Skyline;
  sky: string;
  far: string;
  near: string;
  wall: string;
  accent: string;
  /** A sun in daytime, a moon at night. */
  light: "sun" | "moon";
};

export type SwapType = "swap" | "points";

export type Host = {
  name: string;
  initials: string;
  /** Avatar background. */
  tone: string;
  work: string;
  languages: string[];
  swaps: number;
  verified: boolean;
  memberSince: string;
};

export type Review = {
  author: string;
  initials: string;
  tone: string;
  from: string;
  when: string;
  stay: string;
  body: string;
};

export type Listing = {
  id: string;
  city: string;
  country: string;
  neighborhood: string;
  title: string;
  kind: "Apartment" | "House" | "Loft" | "Studio";
  bedrooms: number;
  beds: number;
  guests: number;
  sizeM2: number;
  wifiMbps: number;
  wifiTested: string;
  workspace: string;
  workExtras: string[];
  timezone: string;
  coworking: { name: string; walkMinutes: number; count: number };
  stay: { minWeeks: number; maxWeeks: number };
  /** Free months, in order. */
  available: string[];
  swapTypes: SwapType[];
  pointsPerNight: number;
  wantsToVisit: string[];
  rating: number;
  reviewCount: number;
  amenities: string[];
  rules: string[];
  description: string;
  host: Host;
  reviews: Review[];
  cover: CoverScene;
  /** Extra covers for the gallery: the same home in other light. */
  gallery: CoverScene[];
};

export type SwapStatus = "requested" | "agreed" | "confirmed" | "completed";

export type Swap = {
  id: string;
  direction: "incoming" | "sent";
  status: SwapStatus;
  type: SwapType;
  listingId: string;
  dates: string;
  nights: number;
  updated: string;
  note: string;
};
