"use client";

import { actionFailed } from "@/lib/action-failed";
import { ArrowLeftRight, Check, Coins, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import {
  missingPointsPrice,
  SERVICE_FEE_PERCENT,
  stayPoints,
  swapPoints,
} from "@swapyx/validation";
import { actionClass } from "@/components/account/ui";
import { DifferenceChoice } from "@/components/app/difference-choice";
import { SwapPair } from "@/components/app/swap-pair";
import type { MemberHome } from "@/modules/account";
import { formatPrice, POINTS_CURRENCY } from "@/modules/billing";
import type { CoverScene, Listing, SwapType } from "@/modules/listings";
import { requestSwap } from "@/modules/swaps";

// Mirrors the limit in @swapyx/core (exchanges.ts).
const MESSAGE_MIN = 20;

const fieldClass =
  "w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function RequestCard({
  listing,
  member,
  canBuyPoints,
  needsMembership,
}: {
  listing: Listing;
  /** Points missing for a stay are for sale. */
  canBuyPoints: boolean;
  /** Asking takes a membership and they have none. */
  needsMembership: boolean;
  /** Null when signed out. */
  member: {
    points: number;
    homes: (MemberHome & { cover: CoverScene })[];
  } | null;
}) {
  const [type, setType] = useState<SwapType>(
    // Without a home to offer, only points can work.
    member && member.homes.length === 0 && listing.swapTypes.includes("points")
      ? "points"
      : listing.swapTypes[0]!,
  );
  const [homeId, setHomeId] = useState(member?.homes[0]?.id);
  const [settle, setSettle] = useState(true);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, start] = useTransition();
  const ids = useId();

  const nights =
    checkIn && checkOut
      ? Math.max(0, (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000)
      : 0;
  const stay = stayPoints(listing.pointsPerNight, nights);
  const points = member?.points ?? 0;
  const myHome = member?.homes.find((home) => home.id === homeId);
  // In a swap whoever gets the better stay pays the difference.
  const difference = swapPoints(
    { perNight: listing.pointsPerNight, nights },
    { perNight: myHome?.pointsPerNight ?? 0, nights },
  );
  const cost =
    type === "points"
      ? stay.total
      : settle && !difference.fromHost
        ? difference.total
        : 0;
  const enough = points >= cost;
  const noHome = type === "swap" && member !== null && !myHome;

  function send() {
    if (nights === 0) return setError("Choose when you arrive and leave.");
    if (message.trim().length < MESSAGE_MIN) {
      return setError(
        `Tell ${listing.host.name} a little about your trip (at least ${MESSAGE_MIN} characters).`,
      );
    }
    setError(null);
    start(async () => {
      const result = await requestSwap({
        hostListingId: listing.id,
        kind: type === "swap" ? "reciprocal" : "points",
        requesterListingId: type === "swap" ? homeId : undefined,
        settleDifference: type === "swap" ? settle : undefined,
        checkIn,
        checkOut,
        message,
      }).catch(actionFailed);
      if (result.ok) setSent(true);
      else setError(result.error);
    });
  }

  if (sent) {
    return (
      <div
        id="request"
        className="scroll-mt-24 rounded-2xl bg-card p-6 text-center shadow-lift ring-1 ring-border/60"
      >
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <Check className="size-6" aria-hidden />
        </span>
        <h2 className="mt-3 font-display text-xl font-semibold" role="status">
          Request sent
        </h2>
        <p className="mt-1 text-muted-foreground">
          {listing.host.name} has 3 days to answer.
        </p>
        <Link href="/swaps" className={actionClass("primary", "mt-4 py-2.5")}>
          See your swaps
        </Link>
      </div>
    );
  }

  return (
    <div
      id="request"
      className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-lift ring-1 ring-border/60 sm:p-6"
    >
      <h2 className="font-display text-xl font-semibold">
        Ask {listing.host.name} for a stay
      </h2>

      {listing.swapTypes.length > 1 && (
        <div
          role="radiogroup"
          aria-label="How you'll stay"
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1"
        >
          {listing.swapTypes.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={type === option}
              onClick={() => {
                setType(option);
                setError(null);
              }}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition",
                type === option
                  ? "bg-card text-ink shadow-card"
                  : "text-muted-foreground hover:text-ink",
              )}
            >
              {option === "swap" ? (
                <ArrowLeftRight className="size-4" aria-hidden />
              ) : (
                <Coins className="size-4" aria-hidden />
              )}
              {option === "swap" ? "Swap homes" : "Use points"}
            </button>
          ))}
        </div>
      )}

      {member === null ? (
        <>
          <p className="mt-4 text-muted-foreground">
            {listing.swapTypes.includes("points")
              ? `Offer your own home in return, or pay ${listing.pointsPerNight} points a night.`
              : "Offer your own home in return."}
          </p>
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/homes/${listing.id}`)}`}
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            Sign in to ask
          </Link>
        </>
      ) : needsMembership ? (
        <>
          <p className="mt-4 text-muted-foreground">
            Members ask each other for stays. Start your membership first: the
            trial is free, and enough to ask.
          </p>
          <Link
            href="/account/membership"
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            See membership
          </Link>
        </>
      ) : noHome ? (
        <p className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
          You need a published home to offer a swap.
          {listing.swapTypes.includes("points") &&
            " You can use points instead."}{" "}
          <Link
            href="/account/homes"
            className="font-semibold underline underline-offset-2"
          >
            Go to your homes
          </Link>
        </p>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <div className="mt-4 grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold">
              Arrive
              <input
                type="date"
                value={checkIn}
                onChange={(event) => setCheckIn(event.target.value)}
                className={cn(fieldClass, "mt-1 h-11 font-normal")}
              />
            </label>
            <label className="text-xs font-semibold">
              Leave
              <input
                type="date"
                value={checkOut}
                min={checkIn || undefined}
                onChange={(event) => setCheckOut(event.target.value)}
                className={cn(fieldClass, "mt-1 h-11 font-normal")}
              />
            </label>
          </div>
          <p
            className="mt-1.5 text-xs text-muted-foreground"
            aria-live="polite"
          >
            {nights > 0 ? `${nights} nights. ` : ""}Stays here are{" "}
            {listing.stay.minWeeks} to {listing.stay.maxWeeks} weeks.
          </p>

          {type === "swap" && myHome ? (
            <div className="mt-4">
              {member.homes.length > 1 && (
                <label className="mb-3 block text-xs font-semibold">
                  Your home to offer
                  <select
                    value={homeId}
                    onChange={(event) => setHomeId(event.target.value)}
                    className={cn(fieldClass, "mt-1 h-11 font-normal")}
                  >
                    {member.homes.map((home) => (
                      <option key={home.id} value={home.id}>
                        {home.city}: {home.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <SwapPair mine={myHome} theirs={listing} size="sm" />
              <p className="mt-3 text-sm text-muted-foreground">
                {listing.host.name} stays in your {myHome.city} home on the same
                dates.
              </p>
              {nights > 0 && (
                <DifferenceChoice
                  className="mt-4"
                  otherName={listing.host.name}
                  difference={difference}
                  viewerPays={!difference.fromHost}
                  settle={settle}
                  onChange={setSettle}
                />
              )}
              {cost > 0 && !enough && (
                <p className="mt-3 text-sm text-warning">
                  You have {points.toLocaleString("en")} points, so{" "}
                  {(cost - points).toLocaleString("en")} are missing.
                </p>
              )}
            </div>
          ) : (
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {listing.pointsPerNight} pts × {nights} nights
                </dt>
                <dd className="font-semibold tabular-nums">
                  {stay.hostEarns.toLocaleString("en")} pts
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  Service fee ({SERVICE_FEE_PERCENT}%)
                </dt>
                <dd className="tabular-nums">
                  {stay.fee.toLocaleString("en")} pts
                </dd>
              </div>
              <div className="flex justify-between border-t pt-2">
                <dt className="font-semibold">Total</dt>
                <dd className="font-semibold tabular-nums">
                  {cost.toLocaleString("en")} pts
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Your balance</dt>
                <dd className="tabular-nums">
                  {points.toLocaleString("en")} pts
                </dd>
              </div>
              <div className="flex justify-between border-t pt-2">
                <dt className="font-semibold">
                  {enough ? "Left after the stay" : "Still needed"}
                </dt>
                <dd
                  className={cn(
                    "font-semibold tabular-nums",
                    enough ? "text-success" : "text-warning",
                  )}
                >
                  {Math.abs(points - cost).toLocaleString("en")} pts
                </dd>
              </div>
            </dl>
          )}

          {!enough && canBuyPoints && (
            <p className="mt-3 rounded-xl bg-accent-soft px-4 py-3 text-sm">
              You pay nothing now. If {listing.host.name} says yes, you have 24
              hours to buy the missing points for{" "}
              <strong className="whitespace-nowrap">
                {formatPrice(
                  missingPointsPrice(cost, cost - points),
                  POINTS_CURRENCY,
                )}
              </strong>{" "}
              and confirm the stay.
            </p>
          )}

          <label
            htmlFor={`${ids}-message`}
            className="mt-4 block text-xs font-semibold"
          >
            Message to {listing.host.name}
          </label>
          <textarea
            id={`${ids}-message`}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="Who you are, who's coming, why these dates"
            className={cn(fieldClass, "mt-1 py-2.5")}
          />

          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={sending || (!enough && !canBuyPoints)}
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            {sending ? "Sending…" : "Send request"}
          </button>
        </form>
      )}
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck
          className="mt-px size-4 shrink-0 text-success"
          aria-hidden
        />
        Nothing is booked until you both confirm. The exact address is shared
        only then.
      </p>
    </div>
  );
}
