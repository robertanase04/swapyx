import Link from "next/link";
import { ArrowLeftRight, CalendarRange, Coins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { PayForStay } from "@/components/account/purchase";
import { ActionButton } from "@/components/app/action-button";
import { CancelSwap } from "@/components/app/cancel-swap";
import { SuggestDates } from "@/components/app/suggest-dates";
import { datesIn } from "@/lib/dates";
import { acceptSwap, declineSwap, withdrawSwap } from "@/modules/swaps";
import type { Stay, Swap } from "@/modules/swaps/server";

/** Pieces of a swap shown both under Swaps and beside its conversation. */

type SwapWords = ReturnType<typeof useTranslations<"swaps">>;

export function chipOf(
  swap: Swap,
  t: SwapWords,
): { label: string; className: string } {
  if (swap.status === "confirmed") {
    return {
      label: t(swap.started ? "happeningNow" : "stepConfirmed"),
      className: "bg-success-soft text-success",
    };
  }
  if (swap.status !== "requested") {
    return {
      label: t(swap.status),
      className: "bg-secondary text-muted-foreground",
    };
  }
  if (swap.awaitingPayment && !swap.myTurn) {
    return {
      label: t("waitingPay", { name: swap.other.name }),
      className: "bg-warning-soft text-warning",
    };
  }
  return swap.myTurn
    ? { label: t("waitingYou"), className: "bg-accent-soft text-ink" }
    : {
        label: t("waitingName", { name: swap.other.name }),
        className: "bg-warning-soft text-warning",
      };
}

export function SwapChip({ swap }: { swap: Swap }) {
  const chip = chipOf(swap, useTranslations("swaps"));
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        chip.className,
      )}
    >
      {chip.label}
    </span>
  );
}

function StayLine({
  who,
  stay,
  open,
}: {
  who: string;
  stay: Stay;
  open: boolean;
}) {
  const t = useTranslations("swaps");
  const dates = datesIn(useLocale());
  return (
    <li className="flex items-start gap-1.5">
      <CalendarRange className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {t.rich("stayLine", {
          name: who,
          city: stay.city,
          dates: dates.stay(stay.checkIn, stay.checkOut),
          nights: stay.nights,
          b: (words) => (
            <span className="font-medium text-foreground">{words}</span>
          ),
        })}
        {open && stay.before && (
          <span className="block text-xs">
            {t.rich("insteadOf", {
              dates: dates.stay(stay.before.checkIn, stay.before.checkOut),
              s: (words) => <s>{words}</s>,
            })}
          </span>
        )}
      </span>
    </li>
  );
}

/** Such as "you pay 2,200 points". */
const pointsText = (t: SwapWords, paying: boolean, points: number) =>
  points === 0 ? t("noPoints") : t(paying ? "youPay" : "youGet", { points });

/** Who stays where and when, and what it costs. */
export function SwapFacts({ swap }: { swap: Swap }) {
  const { myStay, theirStay, other } = swap;
  const open = swap.status === "requested";
  const t = useTranslations("swaps");
  return (
    <ul className="space-y-1.5 text-sm text-muted-foreground">
      {myStay && <StayLine who={t("you")} stay={myStay} open={open} />}
      {theirStay && <StayLine who={other.name} stay={theirStay} open={open} />}
      <li className="flex items-center gap-1.5">
        {swap.kind === "reciprocal" ? (
          <>
            <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
            <span>
              {swap.pointsTotal === 0
                ? t("straightTerms")
                : t("swapTerms", {
                    points: pointsText(t, swap.paying, swap.pointsTotal),
                  })}
              {swap.pointsBefore && (
                <span className="block text-xs">
                  {t("before", {
                    points: pointsText(
                      t,
                      swap.pointsBefore.paying,
                      swap.pointsBefore.points,
                    ),
                  })}
                </span>
              )}
            </span>
          </>
        ) : (
          <>
            <Coins className="size-4" aria-hidden />
            {t(swap.sent ? "costs" : "earns", { points: swap.pointsTotal })}
          </>
        )}
      </li>
    </ul>
  );
}

/** Confirming takes a paid membership: the way to it. */
function NeedsMembership({ swap }: { swap: Swap }) {
  const t = useTranslations("swaps");
  return (
    <div className="w-full rounded-xl bg-accent-soft p-4 text-sm">
      <p className="font-semibold text-ink">
        {[
          swap.awaitingPayment && t("saidYes", { name: swap.other.name }),
          t(
            swap.needsMembership === "start"
              ? "needPaidMembership"
              : "needFirstPayment",
          ),
          swap.awaitingPayment && t("datesKept"),
        ]
          .filter(Boolean)
          .join(" ")}
      </p>
      <Link
        href="/account/membership"
        className={actionClass("primary", "mt-3 py-2.5")}
      >
        {t(
          swap.needsMembership === "start"
            ? "startMembership"
            : "payMembership",
        )}
      </Link>
    </div>
  );
}

/** What is missing before a stay the host agreed to is confirmed. */
function ToPay({ swap }: { swap: Swap }) {
  const t = useTranslations("swaps");
  if (!swap.toPay) return null;
  const { points, amount } = swap.toPay;
  return (
    <div className="w-full rounded-xl bg-accent-soft p-4 text-sm">
      <p className="font-semibold text-ink">
        {[
          swap.awaitingPayment
            ? t("saidYes", { name: swap.other.name })
            : swap.sent
              ? t("happyWithDates", { name: swap.other.name })
              : t("worthMore"),
          t("needPoints", { points }),
          swap.awaitingPayment && t("datesKept"),
        ]
          .filter(Boolean)
          .join(" ")}
      </p>
      {amount === null ? (
        <p className="mt-1 text-muted-foreground">{t("notForSale")}</p>
      ) : (
        <PayForStay exchangeId={swap.id} amount={amount} />
      )}
    </div>
  );
}

/** Everything the viewer can do with an open or upcoming swap. */
export function SwapActions({ swap }: { swap: Swap }) {
  const t = useTranslations("swaps");
  if (swap.status === "confirmed" && !swap.started) {
    return (
      <CancelSwap
        exchangeId={swap.id}
        otherName={swap.other.name}
        forPoints={swap.pointsTotal > 0}
      />
    );
  }
  if (swap.status !== "requested") return null;
  const guestStay = swap.sent ? swap.myStay : swap.theirStay;
  const hostStay = swap.sent ? swap.theirStay : swap.myStay;
  return (
    <div className="flex flex-wrap gap-2">
      {swap.needsMembership ? (
        <NeedsMembership swap={swap} />
      ) : (
        <ToPay swap={swap} />
      )}
      {swap.myTurn && !swap.needsMembership && !swap.toPay && (
        <ActionButton
          action={acceptSwap.bind(null, swap.id, swap.offerNumber)}
          className={actionClass("primary", "py-2.5")}
        >
          {swap.awaitingPayment
            ? t("confirmStay")
            : swap.kind === "reciprocal"
              ? t("acceptSwap")
              : t("acceptDates")}
        </ActionButton>
      )}
      {guestStay && (
        <SuggestDates
          exchangeId={swap.id}
          offerNumber={swap.offerNumber}
          otherName={swap.other.name}
          own={!swap.myTurn}
          guestStay={guestStay}
          hostStay={hostStay}
          viewerIsGuest={swap.sent}
          pointsTotal={swap.pointsTotal}
          pointsFee={swap.pointsFee}
          homePoints={swap.homePoints}
        />
      )}
      <ActionButton
        action={(swap.sent ? withdrawSwap : declineSwap).bind(null, swap.id)}
        className={actionClass("ghost", "py-2.5 text-muted-foreground")}
      >
        {t(swap.sent ? "withdraw" : "decline")}
      </ActionButton>
    </div>
  );
}
