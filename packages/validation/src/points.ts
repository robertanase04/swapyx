/**
 * What a stay for points costs. The guest pays the host's price plus a service
 * fee; the fee goes to nobody, so it takes points out of circulation and
 * makes room for the ones that bonuses and purchases add.
 */
export const SERVICE_FEE_PERCENT = 10;

export type StayPoints = {
  /** What the host receives. */
  hostEarns: number;
  fee: number;
  /** What the guest pays: hostEarns + fee. */
  total: number;
};

export function stayPoints(perNight: number, nights: number): StayPoints {
  const hostEarns = perNight * nights;
  const fee = Math.round((hostEarns * SERVICE_FEE_PERCENT) / 100);
  return { hostEarns, fee, total: hostEarns + fee };
}

export type SwapPoints = {
  /** The difference between the two stays. */
  difference: number;
  fee: number;
  /** What the payer pays: difference + fee. 0 when the stays are equal. */
  total: number;
  /** The host gets the better stay, so the host pays. */
  fromHost: boolean;
};

type StayValue = { perNight: number; nights: number };

/**
 * A swap settled in points. Each stay is worth the home's points a night
 * times the nights, and whoever gets the better stay pays the difference.
 */
export function swapPoints(
  /** The guest's stay at the host's home. */
  guest: StayValue,
  /** The host's stay at the guest's home. */
  host: StayValue,
): SwapPoints {
  const gap = guest.perNight * guest.nights - host.perNight * host.nights;
  const { hostEarns: difference, fee, total } = stayPoints(Math.abs(gap), 1);
  return { difference, fee, total, fromHost: gap < 0 };
}

/** The most nights a member can pay for with bought points in 12 months. */
export const MAX_BOUGHT_NIGHTS = 30;
/** Stripe takes no smaller payment in euros. */
const MIN_CENTS = 50;

/**
 * What the points missing for a stay cost, in euro cents, VAT included: 5
 * cents each up to a fifth of the stay, 8 cents after that. Points are only
 * sold for a stay, never to keep.
 */
export function missingPointsPrice(total: number, missing: number): number {
  const cheap = Math.min(missing, Math.round(total / 5));
  return Math.max(MIN_CENTS, cheap * 5 + (missing - cheap) * 8);
}
