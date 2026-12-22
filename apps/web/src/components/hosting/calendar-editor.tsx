"use client";

import { actionFailed } from "@/lib/action-failed";
import type { HomeCalendarEntry } from "@swapyx/core";
import { ChevronDown, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { formatDate, formatStay } from "@/lib/format";
import { setDates } from "@/modules/hosting";
import { SaveBar } from "./form";

const DAY = 86_400_000;
const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const nightsIn = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const longDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS_AT_FIRST = 6;

type Kind = HomeCalendarEntry["kind"];

const LOOKS: Record<Kind | "free", string> = {
  free: "bg-card text-foreground hover:bg-primary-soft",
  closed: "swapyx-closed text-muted-foreground hover:text-foreground",
  stay: "bg-accent text-ink",
  request: "bg-accent-soft text-ink ring-1 ring-accent ring-inset",
};

/**
 * A home's months as its owner works with them: tap the first and the last
 * night, then close or open them. Each square is a night, so a home closed
 * until the 10th can take a guest arriving on the 11th.
 */
export function CalendarEditor({
  listingId,
  today,
  months,
  entries,
}: {
  listingId: string;
  today: string;
  /** "2027-01", in order. */
  months: string[];
  entries: HomeCalendarEntry[];
}) {
  const [first, setFirst] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [visible, setVisible] = useState(MONTHS_AT_FIRST);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const nights = useMemo(() => {
    const map = new Map<string, HomeCalendarEntry>();
    // An agreed stay or closed date hides a mere request for the same night.
    const order: Kind[] = ["request", "closed", "stay"];
    for (const kind of order) {
      for (const entry of entries.filter((e) => e.kind === kind)) {
        for (let d = entry.checkIn; d < entry.checkOut; d = addDays(d, 1)) {
          map.set(d, entry);
        }
      }
    }
    return map;
  }, [entries]);

  const end = last ?? (first && hovered && hovered > first ? hovered : first);
  const checkOut = end && addDays(end, 1);
  const inRange = (date: string) =>
    Boolean(first && end && date >= first && date <= end);

  const picked: (HomeCalendarEntry | undefined)[] = [];
  if (first && end) {
    for (let d = first; d <= end; d = addDays(d, 1)) picked.push(nights.get(d));
  }
  const stay = picked.find((entry) => entry?.kind === "stay");
  const anyClosed = picked.some((entry) => entry?.kind === "closed");
  const anyFree = picked.some((entry) => entry?.kind !== "closed");

  function pick(date: string) {
    setError(null);
    if (!first || last || date < first) {
      setFirst(date);
      setLast(null);
    } else {
      setLast(date);
    }
  }

  function clear() {
    setFirst(null);
    setLast(null);
    setError(null);
  }

  function save(closed: boolean) {
    if (!first || !checkOut) return;
    start(async () => {
      const result = await setDates({
        listingId,
        checkIn: first,
        checkOut,
        closed,
      }).catch(actionFailed);
      if (result.ok) clear();
      else setError(result.error);
    });
  }

  /** Arrow keys walk through the days, as in any calendar. */
  function walk(event: React.KeyboardEvent<HTMLElement>) {
    const date = (event.target as HTMLElement).dataset.date;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      event.key
    ];
    if (event.key === "Escape") clear();
    if (!date || !step) return;
    event.preventDefault();
    event.currentTarget
      .querySelector<HTMLElement>(`[data-date="${addDays(date, step)}"]`)
      ?.focus();
  }

  const upcoming = entries.filter(
    (entry) => entry.kind !== "closed" && entry.checkOut > today,
  );
  const focusable = first ?? today;

  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-x-5 gap-y-2 px-1 text-sm">
        {(
          [
            ["free", "Free"],
            ["closed", "Closed by you"],
            ["request", "Asked for"],
            ["stay", "Agreed stay"],
          ] as const
        ).map(([kind, label]) => (
          <li key={kind} className="inline-flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                "size-5 rounded-md",
                LOOKS[kind],
                kind === "free" && "ring-1 ring-border",
              )}
            />
            {label}
          </li>
        ))}
      </ul>

      <div
        onKeyDown={walk}
        onMouseLeave={() => setHovered(null)}
        className="grid gap-4 lg:grid-cols-2"
      >
        {months.slice(0, visible).map((month) => {
          const [year, number] = month.split("-").map(Number) as [
            number,
            number,
          ];
          const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
          const blanks =
            (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
          return (
            <section
              key={month}
              aria-label={monthName.format(new Date(`${month}-01`))}
              className="rounded-2xl bg-card p-4 shadow-card sm:p-5"
            >
              <h2 className="mb-3 font-display text-lg font-semibold">
                {monthName.format(new Date(`${month}-01`))}
              </h2>
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAYS.map((day) => (
                  <span
                    key={day}
                    aria-hidden
                    className="pb-1 text-center text-xs font-medium text-muted-foreground"
                  >
                    {day}
                  </span>
                ))}
                {Array.from({ length: blanks }, (_, i) => (
                  <span key={`blank-${i}`} aria-hidden />
                ))}
                {Array.from({ length: days }, (_, i) => {
                  const date = `${month}-${String(i + 1).padStart(2, "0")}`;
                  const entry = nights.get(date);
                  const past = date < today;
                  const chosen = inRange(date);
                  const says = {
                    free: "free",
                    closed: "closed",
                    request: `asked for by ${entry?.guestName ?? "a member"}`,
                    stay: `agreed stay with ${entry?.guestName ?? "a member"}`,
                  }[entry?.kind ?? "free"];
                  return (
                    <button
                      key={date}
                      type="button"
                      data-date={date}
                      disabled={past}
                      tabIndex={date === focusable ? 0 : -1}
                      aria-pressed={chosen}
                      aria-label={`${longDay.format(new Date(date))}, ${says}`}
                      onClick={() => pick(date)}
                      onMouseEnter={() => setHovered(date)}
                      className={cn(
                        "flex aspect-square items-center justify-center rounded-lg text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
                        past
                          ? "text-muted-foreground/40"
                          : chosen
                            ? "bg-primary text-white"
                            : LOOKS[entry?.kind ?? "free"],
                        date === today &&
                          !chosen &&
                          "underline underline-offset-4",
                      )}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {visible < months.length && (
        <button
          type="button"
          onClick={() => setVisible((now) => now + MONTHS_AT_FIRST)}
          className={actionClass("outline", "h-11 w-full")}
        >
          <ChevronDown className="size-4" aria-hidden /> Show later months
        </button>
      )}

      {upcoming.length > 0 && (
        <section className="rounded-2xl bg-card p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Coming up</h2>
          <ul className="mt-2 divide-y">
            {upcoming.map((entry) => (
              <li
                key={`${entry.kind}-${entry.checkIn}-${entry.guestName}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3 last:pb-0"
              >
                <span>
                  <span className="font-medium">
                    {entry.guestName ?? "A member"}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    {formatStay(entry.checkIn, entry.checkOut)}
                  </span>
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    LOOKS[entry.kind],
                  )}
                >
                  {entry.kind === "stay" ? "Agreed" : "Waiting for an answer"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {first && end && checkOut && (
        <SaveBar>
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            {error || stay ? (
              <p className="text-destructive" role="alert">
                {error ??
                  `${stay!.guestName ?? "A member"} has an agreed stay in these dates.`}
              </p>
            ) : (
              <>
                <p className="font-semibold tabular-nums">
                  {first === end ? formatDate(first) : formatStay(first, end)}
                </p>
                <p className="text-muted-foreground">
                  {last
                    ? `${nightsIn(first, checkOut)} ${first === end ? "night" : "nights"}`
                    : "Now choose the last night"}
                </p>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={clear}
              aria-label="Clear the selection"
              className="flex size-10 items-center justify-center rounded-xl hover:bg-secondary"
            >
              <X className="size-5" aria-hidden />
            </button>
            {anyClosed && (
              <button
                type="button"
                disabled={saving}
                onClick={() => save(false)}
                className={actionClass(anyFree ? "outline" : "primary", "h-11")}
              >
                Open
              </button>
            )}
            {anyFree && !stay && (
              <button
                type="button"
                disabled={saving}
                onClick={() => save(true)}
                className={actionClass("primary", "h-11")}
              >
                {saving ? "Saving…" : "Close"}
              </button>
            )}
          </div>
        </SaveBar>
      )}
    </div>
  );
}
