/**
 * Dates as the app shows them. Calendar dates (YYYY-MM-DD) have no time
 * zone, so they are read and printed in UTC.
 */
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

// Raw SQL rows give timestamps as strings, typed columns as Dates.
type DateLike = Date | string;

export const formatDate = (value: DateLike) =>
  dayMonthYear.format(new Date(value));

export const formatMonth = (value: DateLike) =>
  monthYear.format(new Date(value));

/** "5 Feb – 5 Mar 2027", or with both years when they differ. */
export function formatStay(checkIn: string, checkOut: string): string {
  const sameYear = checkIn.slice(0, 4) === checkOut.slice(0, 4);
  const start = (sameYear ? dayMonth : dayMonthYear).format(new Date(checkIn));
  return `${start} – ${dayMonthYear.format(new Date(checkOut))}`;
}

export function ago(value: DateLike): string {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  return days < 60 ? `${days} days ago` : formatDate(value);
}

/** "in 2 days", for a moment in the future. */
export function timeLeft(value: DateLike): string {
  const hours = Math.floor(
    (new Date(value).getTime() - Date.now()) / 3_600_000,
  );
  if (hours < 1) return "in less than an hour";
  if (hours < 24) return hours === 1 ? "in 1 hour" : `in ${hours} hours`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

/** "now", "12 min", "3 h", "2 d", then the date: for narrow lists. */
export function agoShort(value: DateLike): string {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)} d`;
  return dayMonth.format(new Date(value));
}
