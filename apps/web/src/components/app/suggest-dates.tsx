"use client";

import { ArrowRight, CalendarClock, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { stayPoints, swapPoints } from "@swapyx/validation";
import { actionClass } from "@/components/account/ui";
import { datesIn } from "@/lib/dates";
import { useActionFailed } from "@/lib/use-action-failed";
import { DifferenceChoice } from "@/components/app/difference-choice";
import { suggestDates } from "@/modules/swaps";

/** One home in the swap and the dates now on the table for it. */
export type EditableStay = {
  listingId: string;
  city: string;
  checkIn: string;
  checkOut: string;
  minNights: number;
  maxNights: number;
};

type Dates = { checkIn: string; checkOut: string };
type Busy = { listingId: string; ranges: Dates[] }[];

const fieldClass =
  "w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const nightsOf = ({ checkIn, checkOut }: Dates) =>
  checkIn && checkOut
    ? Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000)
    : 0;

const sameDates = (a: Dates, b: Dates) =>
  a.checkIn === b.checkIn && a.checkOut === b.checkOut;

/** Why these dates can't be sent, or null. The server checks again. */
function problemWith(
  t: ReturnType<typeof useTranslations<"suggest">>,
  locale: string,
  stay: EditableStay,
  dates: Dates,
  taken: Dates[],
) {
  const nights = nightsOf(dates);
  if (!dates.checkIn || !dates.checkOut) return t("chooseBoth");
  if (nights < 1) return t("leaveAfter");
  if (nights < stay.minNights || nights > stay.maxNights) {
    return t("stayLimits", {
      city: stay.city,
      min: stay.minNights,
      max: stay.maxNights,
    });
  }
  const clash = taken.find(
    (range) => range.checkIn < dates.checkOut && dates.checkIn < range.checkOut,
  );
  return clash
    ? t("isTaken", {
        city: stay.city,
        dates: datesIn(locale).stay(clash.checkIn, clash.checkOut),
      })
    : null;
}

function DateFields({
  legend,
  who,
  dates,
  taken,
  onChange,
}: {
  legend: string;
  /** Cobalt marks what happens at your home, coral at theirs. */
  who: "yours" | "theirs";
  dates: Dates;
  taken: Dates[];
  onChange: (dates: Dates) => void;
}) {
  const t = useTranslations("suggest");
  const tRequest = useTranslations("request");
  const locale = useLocale();
  const today = new Date().toISOString().slice(0, 10);
  const nights = nightsOf(dates);
  return (
    <fieldset>
      <legend className="flex items-center gap-2 font-semibold">
        <span
          aria-hidden
          className={cn(
            "size-2.5 rounded-full",
            who === "yours" ? "bg-primary" : "bg-accent",
          )}
        />
        {legend}
      </legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="min-w-0 text-xs font-semibold">
          {tRequest("arrive")}
          <input
            type="date"
            value={dates.checkIn}
            min={today}
            onChange={(event) => {
              const checkIn = event.target.value;
              // Moving the arrival keeps the length of the stay.
              const checkOut =
                checkIn && nights > 0
                  ? new Date(Date.parse(checkIn) + nights * 86_400_000)
                      .toISOString()
                      .slice(0, 10)
                  : dates.checkOut;
              onChange({ checkIn, checkOut });
            }}
            className={cn(fieldClass, "mt-1 h-11 font-normal")}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold">
          {tRequest("leave")}
          <input
            type="date"
            value={dates.checkOut}
            min={dates.checkIn || today}
            onChange={(event) =>
              onChange({ ...dates, checkOut: event.target.value })
            }
            className={cn(fieldClass, "mt-1 h-11 font-normal")}
          />
        </label>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground" aria-live="polite">
        {[
          nights > 0 && tRequest("nights", { count: nights }),
          taken.length > 0 &&
            t(taken.length > 3 ? "takenMore" : "taken", {
              dates: taken
                .slice(0, 3)
                .map((range) =>
                  datesIn(locale).stay(range.checkIn, range.checkOut),
                )
                .join(", "),
            }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </fieldset>
  );
}

export function SuggestDates({
  exchangeId,
  offerNumber,
  otherName,
  own,
  guestStay,
  hostStay,
  viewerIsGuest,
  pointsTotal,
  pointsFee,
  homePoints,
  className,
}: {
  exchangeId: string;
  offerNumber: number;
  otherName: string;
  /** The dates on the table are the viewer's: this corrects them. */
  own: boolean;
  /** At the host's home. */
  guestStay: EditableStay;
  /** At the requester's home; null for a points stay. */
  hostStay: EditableStay | null;
  viewerIsGuest: boolean;
  /** What the viewer pays or gets for the dates on the table. */
  pointsTotal: number;
  /** The service fee inside it; 0 when they pay none. */
  pointsFee: number;
  /** Swaps: points a night of each home. */
  homePoints: { atHost: number; atRequester: number } | null;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ids = useId();
  const [guest, setGuest] = useState<Dates>(guestStay);
  const [host, setHost] = useState<Dates>(hostStay ?? guestStay);
  const [together, setTogether] = useState(true);
  const [settle, setSettle] = useState(pointsTotal > 0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<Busy>([]);
  const [error, setError] = useState<string | null>(null);
  const [sending, start] = useTransition();
  const t = useTranslations("suggest");
  const tRequest = useTranslations("request");
  const locale = useLocale();
  const format = useFormatter();
  const actionFailed = useActionFailed();

  const hostDates = together ? guest : host;
  const takenFor = (stay: EditableStay) =>
    busy.find((home) => home.listingId === stay.listingId)?.ranges ?? [];
  const price = stayPoints(
    (pointsTotal - pointsFee) / nightsOf(guestStay),
    Math.max(0, nightsOf(guest)),
  );
  const difference =
    hostStay && homePoints
      ? swapPoints(
          {
            perNight: homePoints.atHost,
            nights: Math.max(0, nightsOf(guest)),
          },
          {
            perNight: homePoints.atRequester,
            nights: Math.max(0, nightsOf(hostDates)),
          },
        )
      : null;
  const cost = pointsFee > 0 ? price.total : price.hostEarns;

  function open() {
    // Start from the dates on the table now, not from an earlier visit.
    const current = {
      checkIn: guestStay.checkIn,
      checkOut: guestStay.checkOut,
    };
    const back = hostStay
      ? { checkIn: hostStay.checkIn, checkOut: hostStay.checkOut }
      : current;
    setGuest(current);
    setHost(back);
    setTogether(sameDates(current, back));
    setSettle(pointsTotal > 0);
    setError(null);
    dialog.current?.showModal();
    // Only a help while choosing, so a failure here stays quiet.
    fetch(`/api/v1/swaps/${exchangeId}/busy-dates`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data: Busy } | null) => body && setBusy(body.data))
      .catch(() => {});
  }

  function send() {
    const problem =
      problemWith(t, locale, guestStay, guest, takenFor(guestStay)) ??
      (hostStay &&
        problemWith(t, locale, hostStay, hostDates, takenFor(hostStay))) ??
      (sameDates(guest, guestStay) &&
      (!hostStay ||
        (sameDates(hostDates, hostStay) && settle === pointsTotal > 0))
        ? hostStay
          ? t("sameOffer")
          : t("sameAsNow")
        : null);
    if (problem) return setError(problem);
    setError(null);
    start(async () => {
      const result = await suggestDates({
        exchangeId,
        offerNumber,
        checkIn: guest.checkIn,
        checkOut: guest.checkOut,
        ...(hostStay
          ? {
              hostCheckIn: hostDates.checkIn,
              hostCheckOut: hostDates.checkOut,
              settleDifference: settle,
            }
          : {}),
        note,
      }).catch(actionFailed);
      if (result.ok) {
        setNote("");
        dialog.current?.close();
      } else {
        setError(result.error);
      }
    });
  }

  const legendFor = (stay: EditableStay, guestSide: boolean) =>
    guestSide === viewerIsGuest
      ? t("youIn", { city: stay.city })
      : t("nameIn", { name: otherName, city: stay.city });

  const title = hostStay
    ? own
      ? t("changeOffer")
      : t("suggestChange")
    : own
      ? t("changeDates")
      : t("suggestDates");

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={actionClass("outline", cn("py-2.5", className))}
      >
        <CalendarClock className="size-4" aria-hidden />
        {title}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={`${ids}-title`}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
        className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-card p-0 text-left text-foreground shadow-lift backdrop:bg-ink/45 backdrop:backdrop-blur-[2px] sm:my-auto sm:max-w-md sm:rounded-2xl"
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
          className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <h2
              id={`${ids}-title`}
              className="text-2xl font-bold tracking-tight"
            >
              {title}
            </h2>
            <button
              type="button"
              aria-label={t("close")}
              onClick={() => dialog.current?.close()}
              className="-mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-secondary"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(hostStay ? "introOffer" : "introDates", { name: otherName })}
          </p>

          <div className="mt-5 space-y-5">
            <DateFields
              legend={
                hostStay && together
                  ? t("bothOfYou")
                  : legendFor(guestStay, true)
              }
              who={viewerIsGuest ? "theirs" : "yours"}
              dates={guest}
              taken={
                hostStay && together
                  ? [...takenFor(guestStay), ...takenFor(hostStay)].sort(
                      (a, b) => a.checkIn.localeCompare(b.checkIn),
                    )
                  : takenFor(guestStay)
              }
              onChange={setGuest}
            />
            {hostStay && (
              <>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={together}
                    onChange={(event) => {
                      setTogether(event.target.checked);
                      if (!event.target.checked) setHost(guest);
                    }}
                    className="size-4.5 accent-primary"
                  />
                  {t("sameDates")}
                </label>
                {!together && (
                  <DateFields
                    legend={legendFor(hostStay, false)}
                    who={viewerIsGuest ? "yours" : "theirs"}
                    dates={host}
                    taken={takenFor(hostStay)}
                    onChange={setHost}
                  />
                )}
              </>
            )}
          </div>

          {difference && (
            <DifferenceChoice
              className="mt-5"
              otherName={otherName}
              difference={difference}
              viewerPays={difference.fromHost !== viewerIsGuest}
              settle={settle}
              onChange={setSettle}
            />
          )}

          {!hostStay && pointsTotal > 0 && (
            <p className="mt-4 flex items-center justify-between rounded-xl bg-secondary/60 px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                {t(viewerIsGuest ? "youPay" : "youEarn")}
              </span>
              <span className="inline-flex items-center gap-2 font-semibold tabular-nums">
                {cost !== pointsTotal && (
                  <>
                    <s className="font-normal text-muted-foreground">
                      {format.number(pointsTotal)}
                    </s>
                    <ArrowRight
                      className="size-3.5 text-muted-foreground"
                      aria-label={t("now")}
                    />
                  </>
                )}
                {tRequest("points", { points: format.number(cost) })}
              </span>
            </p>
          )}

          <label
            htmlFor={`${ids}-note`}
            className="mt-5 block text-xs font-semibold"
          >
            {t.rich("messageTo", {
              name: otherName,
              small: (words) => (
                <span className="font-normal text-muted-foreground">
                  {words}
                </span>
              ),
            })}
          </label>
          <textarea
            id={`${ids}-note`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            maxLength={4000}
            placeholder={t(hostStay ? "whyOffer" : "whyDates")}
            className={cn(fieldClass, "mt-1 py-2.5")}
          />

          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={sending}
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            {sending ? tRequest("sending") : t("send", { name: otherName })}
          </button>
        </form>
      </dialog>
    </>
  );
}
