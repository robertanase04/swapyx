/**
 * What a points stay costs. The guest pays the host's price plus a service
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
