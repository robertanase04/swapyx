import { DomainError } from "./errors";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Parses YYYY-MM-DD as a calendar date, rejecting impossible days. */
export function parseDate(value: string, field: string): number {
  if (!ISO_DATE.test(value)) {
    throw new DomainError("INVALID", `${field} must be a date (YYYY-MM-DD).`);
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  if (
    Number.isNaN(time) ||
    new Date(time).toISOString().slice(0, 10) !== value
  ) {
    throw new DomainError("INVALID", `${field} is not a real date.`);
  }
  return time;
}

/** Nights between two dates; check-out must come after check-in. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const nights =
    (parseDate(checkOut, "checkOut") - parseDate(checkIn, "checkIn")) / DAY_MS;
  if (nights < 1) {
    throw new DomainError("INVALID", "Check-out must be after check-in.");
  }
  return nights;
}

export function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "5 Feb 2027 – 5 Mar 2027", for text written by the system. */
export function formatRange(checkIn: string, checkOut: string): string {
  const format = (date: string) => DAY_MONTH_YEAR.format(new Date(date));
  return `${format(checkIn)} – ${format(checkOut)}`;
}
