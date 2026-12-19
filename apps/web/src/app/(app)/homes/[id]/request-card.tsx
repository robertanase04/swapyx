"use client";

import {
  ArrowLeftRight,
  CalendarRange,
  Check,
  Coins,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { SwapPair } from "@/components/app/swap-pair";
import type { Listing, SwapType } from "@/modules/listings";

const NIGHTS = 42;

export function RequestCard({
  listing,
  myHome,
  points,
}: {
  listing: Listing;
  myHome: Listing;
  points: number;
}) {
  const [type, setType] = useState<SwapType>(listing.swapTypes[0]!);
  const [sent, setSent] = useState(false);
  const cost = NIGHTS * listing.pointsPerNight;
  const enough = points >= cost;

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
              onClick={() => setType(option)}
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

      <div className="mt-4 flex items-center gap-3 rounded-xl border px-4 py-3">
        <CalendarRange className="size-5 text-primary" aria-hidden />
        <div className="flex-1">
          <p className="text-xs font-semibold">Dates</p>
          <p>2 Mar – 13 Apr 2027</p>
        </div>
        <span className="text-sm text-muted-foreground">{NIGHTS} nights</span>
      </div>

      {type === "swap" ? (
        <div className="mt-4">
          <SwapPair mine={myHome} theirs={listing} size="sm" />
          <p className="mt-3 text-sm text-muted-foreground">
            {listing.host.name} stays in your {myHome.city} home while you stay
            in theirs. No points change hands.
          </p>
        </div>
      ) : (
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              {listing.pointsPerNight} pts × {NIGHTS} nights
            </dt>
            <dd className="font-semibold tabular-nums">
              {cost.toLocaleString("en")} pts
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Your balance</dt>
            <dd className="tabular-nums">{points.toLocaleString("en")} pts</dd>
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
          {!enough && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning">
              Host a guest for {Math.ceil((cost - points) / 50)} nights to earn
              the rest, or shorten the stay.
            </p>
          )}
        </dl>
      )}

      <button
        type="button"
        disabled={sent}
        onClick={() => setSent(true)}
        className={cn(
          "mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition",
          sent
            ? "bg-success-soft text-success"
            : "bg-primary text-primary-foreground hover:bg-primary/90",
        )}
      >
        {sent ? (
          <>
            <Check className="size-5" aria-hidden /> Request sent
          </>
        ) : (
          "Send request"
        )}
      </button>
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
