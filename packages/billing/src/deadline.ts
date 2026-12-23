/**
 * The 14 days to withdraw, counted as EU Regulation 1182/71 asks: the day of
 * the purchase isn't counted, and a period that would end on a weekend or a
 * public holiday ends on the next working day. The holidays are Romania's,
 * where Swapyx is established.
 */
export const WITHDRAWAL_DAYS = 14;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Month and day, as in the Romanian Labour Code, art. 139. */
const FIXED_HOLIDAYS = new Set([
  "01-01",
  "01-02",
  "01-06",
  "01-07",
  "01-24",
  "05-01",
  "06-01",
  "08-15",
  "11-30",
  "12-01",
  "12-25",
  "12-26",
]);

/** Orthodox Easter Sunday (Meeus), as a UTC midnight. Right until 2099. */
function easter(year: number): number {
  const d = (19 * (year % 19) + 15) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  // 13 days between the Julian and the Gregorian calendar.
  return Date.UTC(year, month - 1, day + 13);
}

function isWorkingDay(time: number): boolean {
  const date = new Date(time);
  if (date.getUTCDay() % 6 === 0) return false;
  if (FIXED_HOLIDAYS.has(date.toISOString().slice(5, 10))) return false;
  const sinceEaster = (time - easter(date.getUTCFullYear())) / DAY_MS;
  // Good Friday, Easter Monday and Whit Monday; the Sundays are out already.
  return ![-2, 1, 50].includes(sinceEaster);
}

export type Deadline = {
  /** YYYY-MM-DD, the last day to withdraw. */
  lastDay: string;
  /** The moment that day is over everywhere in the EU. */
  endsAt: Date;
};

export function withdrawalDeadline(from: Date): Deadline {
  // The day it was in Romania in summer, the EU's earliest clock, and the end
  // of the day in the Azores in winter, its latest: never a day too short.
  const local = from.getTime() + 3 * HOUR_MS;
  let last = Math.floor(local / DAY_MS) * DAY_MS + WITHDRAWAL_DAYS * DAY_MS;
  while (!isWorkingDay(last)) last += DAY_MS;
  return {
    lastDay: new Date(last).toISOString().slice(0, 10),
    endsAt: new Date(last + DAY_MS + HOUR_MS),
  };
}
