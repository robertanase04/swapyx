import type { Amenity } from "./amenities";

/**
 * How many points a night a home is worth. The app works it out, not the
 * host, so two homes alike in the same place cost the same and nobody can
 * price themselves into more points.
 *
 * The figures are estimates of what a night in such a home costs, in euros,
 * times ten. That link is for us only: points can't be turned into money
 * and the site never says they are worth any.
 */

/** Raise it whenever a figure below changes: a timed job then works out
 *  every home again. */
export const PRICING_VERSION = 1;

const POINTS_PER_EURO = 10;
export const NIGHT_POINTS_MIN = 100;
export const NIGHT_POINTS_MAX = 3000;

/** A one-bedroom apartment outside the big names, euros a night. */
const COUNTRY_BASE: [euros: number, countries: string][] = [
  [100, "CH IS NO MC LI BM KY"],
  [85, "US GB IE DK LU NL SG AU NZ IL QA AE SE FI"],
  [72, "FR DE AT BE IT CA MT SM HK BS BB"],
  [62, "ES PT GR CY SI EE JP KR HR CZ TW SA KW BH OM CR UY PR PA"],
  [
    50,
    "PL HU SK LT LV RO BG ME MX BR CL TR ZA MU SC MV CN MY DO JM CU AR RU JO",
  ],
  [
    42,
    "RS BA AL MK MD GE AM AZ UA BY TH ID VN PH CO PE EC MA TN EG KE TZ NA BW BO GT",
  ],
];
const OTHER_COUNTRY = 45;

/** Places that cost clearly more than the rest of their country. */
const CITY_FACTOR: Record<string, [factor: number, cities: string][]> = {
  AE: [[1.2, "dubai"]],
  AR: [[1.15, "buenos aires"]],
  AT: [[1.2, "vienna, wien, salzburg, innsbruck"]],
  AU: [
    [1.35, "sydney"],
    [1.15, "melbourne, byron bay"],
  ],
  BE: [[1.2, "brussels, bruxelles, bruges, brugge"]],
  BR: [[1.25, "rio de janeiro, sao paulo, florianopolis"]],
  CA: [[1.25, "toronto, vancouver, montreal"]],
  CH: [[1.3, "zurich, geneva, geneve, zermatt, lucerne"]],
  CO: [[1.15, "cartagena, medellin"]],
  CZ: [[1.3, "prague, praha"]],
  DE: [
    [1.35, "munich, munchen"],
    [1.2, "berlin, hamburg, frankfurt, frankfurt am main, cologne, koln"],
  ],
  DK: [[1.35, "copenhagen, kobenhavn"]],
  EE: [[1.1, "tallinn"]],
  ES: [
    [1.5, "barcelona, ibiza, eivissa"],
    [
      1.35,
      "madrid, palma, palma de mallorca, san sebastian, donostia / san sebastian, marbella",
    ],
    [1.2, "valencia, sevilla, seville, malaga"],
  ],
  FI: [[1.1, "helsinki"]],
  FR: [
    [1.7, "paris"],
    [1.35, "nice, cannes, saint-tropez, chamonix, chamonix-mont-blanc"],
    [1.15, "lyon, bordeaux, marseille, annecy"],
  ],
  GB: [
    [1.7, "london"],
    [1.35, "edinburgh"],
    [1.2, "bath, oxford, cambridge, brighton"],
  ],
  GR: [
    [1.6, "santorini, thira, mykonos"],
    [1.15, "athens"],
  ],
  HR: [[1.3, "dubrovnik, split, hvar"]],
  HU: [[1.25, "budapest"]],
  ID: [[1.35, "canggu, ubud, seminyak, uluwatu"]],
  IE: [[1.35, "dublin"]],
  IL: [[1.3, "tel aviv, tel aviv-yafo, jerusalem"]],
  IT: [
    [1.5, "venice, venezia, milan, milano, positano, capri"],
    [1.35, "rome, roma, florence, firenze"],
    [1.15, "bologna, naples, napoli, verona"],
  ],
  JP: [
    [1.35, "tokyo"],
    [1.2, "kyoto, osaka"],
  ],
  KR: [[1.25, "seoul"]],
  MA: [[1.15, "marrakech, marrakesh"]],
  MX: [[1.25, "mexico city, ciudad de mexico, tulum, playa del carmen"]],
  NL: [
    [1.6, "amsterdam"],
    [1.15, "utrecht, haarlem, the hague, rotterdam"],
  ],
  NO: [[1.15, "oslo, bergen, tromso"]],
  PL: [[1.2, "warsaw, warszawa, krakow, gdansk"]],
  PT: [
    [1.5, "lisbon, lisboa"],
    [1.3, "porto, cascais, lagos, albufeira"],
    [1.15, "funchal, faro"],
  ],
  RO: [
    [1.2, "bucharest, bucuresti, cluj-napoca, brasov"],
    [1.1, "sibiu, timisoara, constanta"],
  ],
  SE: [[1.2, "stockholm"]],
  TH: [[1.2, "bangkok, phuket, ko samui"]],
  TR: [[1.25, "istanbul, bodrum"]],
  US: [
    [1.9, "new york, new york city, manhattan"],
    [
      1.6,
      "san francisco, boston, miami beach, honolulu, los angeles, santa monica",
    ],
    [1.35, "miami, seattle, washington, san diego, brooklyn, chicago, austin"],
  ],
  ZA: [[1.3, "cape town"]],
};

/** "Bucureşti" and " bucuresti " are the same town. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ø/gi, "o")
    .replace(/ł/gi, "l")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const BASE = new Map(
  COUNTRY_BASE.flatMap(([euros, countries]) =>
    countries.split(" ").map((code) => [code, euros] as const),
  ),
);
const CITIES = new Map(
  Object.entries(CITY_FACTOR).flatMap(([country, groups]) =>
    groups.flatMap(([factor, cities]) =>
      cities.split(", ").map((city) => [`${country}:${city}`, factor] as const),
    ),
  ),
);

/** What each extra adds, in percent; together at most EXTRAS_MAX. */
const EXTRAS: Partial<Record<Amenity, number>> = {
  pool: 10,
  sea_view: 8,
  garden: 4,
  terrace: 4,
  air_conditioning: 3,
  parking: 3,
  mountain_view: 3,
  dishwasher: 2,
  washing_machine: 2,
};
const OFFICE = 5;
const EXTRAS_MAX = 20;

/** The more bedrooms, the more a night costs, but not in proportion. */
function sizeFactor(home: Pick<PricedHome, "homeType" | "bedrooms">) {
  const { homeType, bedrooms } = home;
  const size =
    bedrooms <= 0
      ? 0.85
      : bedrooms <= 4
        ? [1, 1.35, 1.7, 2][bedrooms - 1]!
        : 2 + (bedrooms - 4) * 0.25;
  return homeType === "house" ? size * 1.1 : size;
}

export type PricedHome = {
  homeType: "apartment" | "house" | "studio";
  bedrooms: number;
  city: string;
  countryCode: string;
  hasOfficeWithDoor: boolean;
  amenities: readonly string[];
};

export type NightPoints = {
  perNight: number;
  /** A usual one-bedroom apartment in the same place. */
  placePoints: number;
  /** Points the size and type add; below 0 for a studio. */
  sizePoints: number;
  /** Points the extras add. */
  extraPoints: number;
  /** The extras that counted. */
  extras: (Amenity | "office")[];
};

const tens = (points: number) => Math.round(points / 10) * 10;

/** The points for a night, and what makes them up; the parts add up. */
export function nightPoints(home: PricedHome): NightPoints {
  const base = BASE.get(home.countryCode) ?? OTHER_COUNTRY;
  const city = CITIES.get(`${home.countryCode}:${plain(home.city)}`) ?? 1;
  const place = base * city * POINTS_PER_EURO;
  const sized = place * sizeFactor(home);

  const extras: NightPoints["extras"] = home.hasOfficeWithDoor
    ? ["office"]
    : [];
  let percent = home.hasOfficeWithDoor ? OFFICE : 0;
  for (const [word, adds] of Object.entries(EXTRAS)) {
    if (home.amenities.includes(word)) {
      extras.push(word as Amenity);
      percent += adds;
    }
  }
  const all = sized * (1 + Math.min(percent, EXTRAS_MAX) / 100);

  const perNight = Math.min(
    NIGHT_POINTS_MAX,
    Math.max(NIGHT_POINTS_MIN, tens(all)),
  );
  const placePoints = tens(place);
  const sizePoints = tens(sized) - placePoints;
  return {
    perNight,
    placePoints,
    sizePoints,
    extraPoints: perNight - placePoints - sizePoints,
    extras,
  };
}
