"use client";

import { ArrowLeftRight, Check, Coins, ShieldCheck } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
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
import { useActionFailed } from "@/lib/use-action-failed";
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
  needsVerifiedId,
  dates,
}: {
  listing: Listing;
  /** Points missing for a stay are for sale. */
  canBuyPoints: boolean;
  /** Asking takes a membership and they have none. */
  needsMembership: boolean;
  /** The host only takes verified members and theirs isn't checked. */
  needsVerifiedId: boolean;
  /** Already chosen, such as those of a cheap flight. */
  dates: { checkIn: string; checkOut: string } | null;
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
  const [checkIn, setCheckIn] = useState(dates?.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(dates?.checkOut ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, start] = useTransition();
  const ids = useId();
  const t = useTranslations("request");
  const tHome = useTranslations("home");
  const format = useFormatter();
  const locale = useLocale();
  const actionFailed = useActionFailed();
  const host = listing.host.name;
  const pts = (amount: number) =>
    t("points", { points: format.number(amount) });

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
    if (nights === 0) return setError(t("chooseDates"));
    if (message.trim().length < MESSAGE_MIN) {
      return setError(t("tooShort", { name: host, count: MESSAGE_MIN }));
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
          {t("sentTitle")}
        </h2>
        <p className="mt-1 text-muted-foreground">
          {t("sentBody", { name: host })}
        </p>
        <Link href="/swaps" className={actionClass("primary", "mt-4 py-2.5")}>
          {t("seeSwaps")}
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
        {t("title", { name: host })}
      </h2>

      {listing.swapTypes.length > 1 && (
        <div
          role="radiogroup"
          aria-label={t("how")}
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
              {t(option === "swap" ? "swapHomes" : "usePoints")}
            </button>
          ))}
        </div>
      )}

      {member === null ? (
        <>
          <p className="mt-4 text-muted-foreground">
            {listing.swapTypes.includes("points")
              ? t("offerOrPay", {
                  points: format.number(listing.pointsPerNight),
                })
              : t("offerOnly")}
          </p>
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/homes/${listing.id}`)}`}
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            {t("signIn")}
          </Link>
        </>
      ) : needsMembership ? (
        <>
          <p className="mt-4 text-muted-foreground">{t("membershipBody")}</p>
          <Link
            href="/account/membership"
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            {t("seeMembership")}
          </Link>
        </>
      ) : needsVerifiedId ? (
        <>
          <p className="mt-4 text-muted-foreground">
            {t("verifiedOnly", { name: host })}
          </p>
          <Link
            href="/account/verification"
            className={actionClass("primary", "mt-4 h-12 w-full text-base")}
          >
            {t("verifyId")}
          </Link>
        </>
      ) : noHome ? (
        <p className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
          {t.rich(
            listing.swapTypes.includes("points")
              ? "needHomeOrPoints"
              : "needHome",
            {
              link: (words) => (
                <Link
                  href="/account/homes"
                  className="font-semibold underline underline-offset-2"
                >
                  {words}
                </Link>
              ),
            },
          )}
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
              {t("arrive")}
              <input
                type="date"
                value={checkIn}
                onChange={(event) => setCheckIn(event.target.value)}
                className={cn(fieldClass, "mt-1 h-11 font-normal")}
              />
            </label>
            <label className="text-xs font-semibold">
              {t("leave")}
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
            {nights > 0 && `${t("nights", { count: nights })} · `}
            {tHome("stays", {
              min: listing.stay.minWeeks,
              max: listing.stay.maxWeeks,
            })}
          </p>

          {type === "swap" && myHome ? (
            <div className="mt-4">
              {member.homes.length > 1 && (
                <label className="mb-3 block text-xs font-semibold">
                  {t("yourHome")}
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
                {t("theyStay", { name: host, city: myHome.city })}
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
                  {t("missing", {
                    points: format.number(points),
                    missing: format.number(cost - points),
                  })}
                </p>
              )}
            </div>
          ) : (
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {t("perNight", {
                    points: format.number(listing.pointsPerNight),
                    nights,
                  })}
                </dt>
                <dd className="font-semibold tabular-nums">
                  {pts(stay.hostEarns)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {t("fee", { percent: SERVICE_FEE_PERCENT })}
                </dt>
                <dd className="tabular-nums">{pts(stay.fee)}</dd>
              </div>
              <div className="flex justify-between border-t pt-2">
                <dt className="font-semibold">{t("total")}</dt>
                <dd className="font-semibold tabular-nums">{pts(cost)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t("balance")}</dt>
                <dd className="tabular-nums">{pts(points)}</dd>
              </div>
              <div className="flex justify-between border-t pt-2">
                <dt className="font-semibold">
                  {t(enough ? "left" : "needed")}
                </dt>
                <dd
                  className={cn(
                    "font-semibold tabular-nums",
                    enough ? "text-success" : "text-warning",
                  )}
                >
                  {pts(Math.abs(points - cost))}
                </dd>
              </div>
            </dl>
          )}

          {!enough && canBuyPoints && (
            <p className="mt-3 rounded-xl bg-accent-soft px-4 py-3 text-sm">
              {t.rich("buyLater", {
                name: host,
                price: formatPrice(
                  missingPointsPrice(cost, cost - points),
                  POINTS_CURRENCY,
                  locale,
                ),
                b: (words) => (
                  <strong className="whitespace-nowrap">{words}</strong>
                ),
              })}
            </p>
          )}

          <label
            htmlFor={`${ids}-message`}
            className="mt-4 block text-xs font-semibold"
          >
            {t("messageTo", { name: host })}
          </label>
          <textarea
            id={`${ids}-message`}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={3}
            maxLength={4000}
            placeholder={t("messageExample")}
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
            {t(sending ? "sending" : "send")}
          </button>
        </form>
      )}
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck
          className="mt-px size-4 shrink-0 text-success"
          aria-hidden
        />
        {t("nothingBooked")}
      </p>
    </div>
  );
}
