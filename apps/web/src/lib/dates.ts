/**
 * Dates in the member's language. Calendar dates (YYYY-MM-DD) have no time
 * zone, so they are read and printed in UTC.
 *
 * In a component: `datesIn(useLocale())`, or `datesIn(await getLocale())`
 * where it is async.
 */

// Raw SQL rows give timestamps as strings, typed columns as Dates.
type DateLike = Date | string;

const HOUR = 3_600_000;

function build(locale: string) {
  // Day before month in English too: most members are in Europe.
  const tag = locale === "en" ? "en-GB" : locale;
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...options });
  const dayMonth = format({ day: "numeric", month: "short" });
  const full = format({ day: "numeric", month: "short", year: "numeric" });
  const monthYear = format({ month: "long", year: "numeric" });
  const month = format({ month: "short" });
  const weekday = format({ weekday: "short" });
  const dayMonthYear = format({
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const longDate = format({
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const relative = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
  const ahead = new Intl.RelativeTimeFormat(tag, { numeric: "always" });
  const short = (amount: number, unit: "minute" | "hour" | "day") =>
    new Intl.NumberFormat(tag, {
      style: "unit",
      unit,
      unitDisplay: "short",
    }).format(amount);

  return {
    /** "5 Feb 2027" */
    date: (value: DateLike) => full.format(new Date(value)),
    /** "February 2027" */
    month: (value: DateLike) => monthYear.format(new Date(value)),
    /** "Feb", for a month from 1 to 12. */
    monthName: (number: number) =>
      month.format(new Date(Date.UTC(2027, number - 1, 1))),
    /** "Mon" to "Sun": 4 January 2027 is a Monday. */
    weekdays: Array.from({ length: 7 }, (_, day) =>
      weekday.format(new Date(Date.UTC(2027, 0, 4 + day))),
    ),
    /** "5 February 2027" */
    fullDate: (value: DateLike) => dayMonthYear.format(new Date(value)),
    /** "Friday, 5 February 2027" */
    longDay: (value: DateLike) => longDate.format(new Date(value)),
    /** "5 Feb – 5 Mar 2027", or with both years when they differ. */
    stay: (checkIn: string, checkOut: string) =>
      // The server and the browser may not agree on which space to use
      // around the dash, and React compares the two.
      full
        .formatRange(new Date(checkIn), new Date(checkOut))
        .replace(/[\u2009\u202f\u00a0]/g, " "),
    /** "3 hours ago", "yesterday", then the date. */
    ago(value: DateLike): string {
      const minutes = Math.floor(
        (Date.now() - new Date(value).getTime()) / 60_000,
      );
      if (minutes < 2) return relative.format(0, "second");
      if (minutes < 60) return relative.format(-minutes, "minute");
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return relative.format(-hours, "hour");
      const days = Math.floor(hours / 24);
      return days < 60
        ? relative.format(-days, "day")
        : full.format(new Date(value));
    },
    /** "in 2 days", for a moment in the future. */
    timeLeft(value: DateLike): string {
      const left = Math.max(0, new Date(value).getTime() - Date.now());
      if (left < HOUR) return ahead.format(Math.ceil(left / 60_000), "minute");
      const hours = Math.floor(left / HOUR);
      return hours < 24
        ? ahead.format(hours, "hour")
        : ahead.format(Math.floor(hours / 24), "day");
    },
    /** "now", "12 min", "3 hr", "2 days", then the date: for narrow lists. */
    agoShort(value: DateLike): string {
      const minutes = Math.floor(
        (Date.now() - new Date(value).getTime()) / 60_000,
      );
      if (minutes < 1) return relative.format(0, "second");
      if (minutes < 60) return short(minutes, "minute");
      if (minutes < 1440) return short(Math.floor(minutes / 60), "hour");
      if (minutes < 10_080) return short(Math.floor(minutes / 1440), "day");
      return dayMonth.format(new Date(value));
    },
  };
}

const built = new Map<string, ReturnType<typeof build>>();

export function datesIn(locale: string) {
  let dates = built.get(locale);
  if (!dates) {
    dates = build(locale);
    built.set(locale, dates);
  }
  return dates;
}
