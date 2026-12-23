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
  /** The home's own first photo, shown in place of the drawing. */
  photo?: string;
};

export type SwapType = "swap" | "points";

export type Host = {
  name: string;
  initials: string;
  /** Avatar background. */
  tone: string;
  photo?: string | null;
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
  photo?: string | null;
  when: string;
  body: string;
};

export type Listing = {
  id: string;
  /** The member whose home it is; absent in the sample data. */
  ownerId?: string;
  /** We compared photos taken there with this listing. */
  homeVerified?: boolean;
  /** The host only takes requests from members with a verified ID. */
  verifiedOnly?: boolean;
  /** False when the host keeps their pages out of search engines. */
  inSearchEngines?: boolean;
  city: string;
  country: string;
  neighborhood: string;
  title: string;
  kind: string;
  bedrooms: number;
  beds: number;
  guests: number;
  sizeM2: number;
  /** Null when the host hasn't said. */
  wifiMbps: number | null;
  /** When the speed was measured in Swapyx; null if the host typed it in. */
  wifiTested: string | null;
  workspace: string;
  workExtras: string[];
  timezone: string;
  coworking: { name: string; walkMinutes: number; count: number };
  stay: { minWeeks: number; maxWeeks: number };
  /** Free months, 1 to 12, in order. */
  available: number[];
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
  /** The home's own photos, the cover first. Empty until the host adds some. */
  photos: ListingPhoto[];
};

export type ListingPhoto = {
  url: string;
  thumbnail: string;
  width: number;
  height: number;
  /** What it shows, such as "Kitchen". */
  label: string | null;
};
