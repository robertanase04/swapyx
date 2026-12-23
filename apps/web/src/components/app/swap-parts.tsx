import Link from "next/link";
import { ArrowLeftRight, CalendarRange, Coins } from "lucide-react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { PayForStay } from "@/components/account/purchase";
import { ActionButton } from "@/components/app/action-button";
import { CancelSwap } from "@/components/app/cancel-swap";
import { SuggestDates } from "@/components/app/suggest-dates";
import { formatStay } from "@/lib/format";
import { acceptSwap, declineSwap, withdrawSwap } from "@/modules/swaps";
import type { Stay, Swap } from "@/modules/swaps/server";

/** Pieces of a swap shown both under Swaps and beside its conversation. */

const closed: Partial<Record<Swap["status"], string>> = {
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
  cancelled: "Cancelled",
  completed: "Completed",
};

export function chipOf(swap: Swap): { label: string; className: string } {
  if (swap.status === "confirmed") {
    return {
      label: swap.started ? "Happening now" : "Confirmed",
      className: "bg-success-soft text-success",
    };
  }
  if (swap.status !== "requested") {
    return {
      label: closed[swap.status] ?? swap.status,
      className: "bg-secondary text-muted-foreground",
    };
  }
  if (swap.awaitingPayment && !swap.myTurn) {
    return {
      label: `Waiting for ${swap.other.name} to pay`,
      className: "bg-warning-soft text-warning",
    };
  }
  return swap.myTurn
    ? { label: "Waiting for you", className: "bg-accent-soft text-ink" }
    : {
        label: `Waiting for ${swap.other.name}`,
        className: "bg-warning-soft text-warning",
      };
}

export function SwapChip({ swap }: { swap: Swap }) {
  const chip = chipOf(swap);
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
  return (
    <li className="flex items-start gap-1.5">
      <CalendarRange className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <span className="font-medium text-foreground">
          {who} in {stay.city}
        </span>
        : {formatStay(stay.checkIn, stay.checkOut)} · {stay.nights} nights
        {open && stay.before && (
          <span className="block text-xs">
            Instead of{" "}
            <s>{formatStay(stay.before.checkIn, stay.before.checkOut)}</s>
          </span>
        )}
      </span>
    </li>
  );
}

/** Such as "you pay 2,200 points". */
const pointsText = (paying: boolean, points: number) =>
  points === 0
    ? "no points"
    : `you ${paying ? "pay" : "get"} ${points.toLocaleString("en")} points`;

/** Who stays where and when, and what it costs. */
export function SwapFacts({ swap }: { swap: Swap }) {
  const { myStay, theirStay, other } = swap;
  const open = swap.status === "requested";
  return (
    <ul className="space-y-1.5 text-sm text-muted-foreground">
      {myStay && <StayLine who="You" stay={myStay} open={open} />}
      {theirStay && <StayLine who={other.name} stay={theirStay} open={open} />}
      <li className="flex items-center gap-1.5">
        {swap.kind === "reciprocal" ? (
          <>
            <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
            <span>
              {swap.pointsTotal === 0 ? "Straight swap, " : "Swap, "}
              {pointsText(swap.paying, swap.pointsTotal)}
              {swap.pointsBefore && (
                <span className="block text-xs">
                  Before:{" "}
                  {pointsText(
                    swap.pointsBefore.paying,
                    swap.pointsBefore.points,
                  )}
                </span>
              )}
            </span>
          </>
        ) : (
          <>
            <Coins className="size-4" aria-hidden />
            {swap.sent ? "You pay" : "You earn"}{" "}
            {swap.pointsTotal.toLocaleString("en")} points
          </>
        )}
      </li>
    </ul>
  );
}

/** Confirming takes a paid membership: the way to it. */
function NeedsMembership({ swap }: { swap: Swap }) {
  return (
    <div className="w-full rounded-xl bg-accent-soft p-4 text-sm">
      <p className="font-semibold text-ink">
        {swap.awaitingPayment && `${swap.other.name} said yes. `}
        {swap.needsMembership === "start"
          ? "You need a paid membership to confirm swaps."
          : "Confirming takes your membership's first payment."}
        {swap.awaitingPayment && " The dates are kept for you until then."}
      </p>
      <Link
        href="/account/membership"
        className={actionClass("primary", "mt-3 py-2.5")}
      >
        {swap.needsMembership === "start"
          ? "Start your membership"
          : "Pay for your membership"}
      </Link>
    </div>
  );
}

/** What is missing before a stay the host agreed to is confirmed. */
function ToPay({ swap }: { swap: Swap }) {
  if (!swap.toPay) return null;
  const { points, amount } = swap.toPay;
  return (
    <div className="w-full rounded-xl bg-accent-soft p-4 text-sm">
      <p className="font-semibold text-ink">
        {swap.awaitingPayment
          ? `${swap.other.name} said yes. `
          : swap.sent
            ? `${swap.other.name} is happy with these dates. `
            : "Your stay is worth more than theirs. "}
        You need {points.toLocaleString("en")} more points to confirm.
        {swap.awaitingPayment && " The dates are kept for you until then."}
      </p>
      {amount === null ? (
        <p className="mt-1 text-muted-foreground">
          Points aren&apos;t for sale right now. You can earn them by hosting.
        </p>
      ) : (
        <PayForStay exchangeId={swap.id} amount={amount} />
      )}
    </div>
  );
}

/** Everything the viewer can do with an open or upcoming swap. */
export function SwapActions({ swap }: { swap: Swap }) {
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
            ? "Confirm the stay"
            : swap.kind === "reciprocal"
              ? "Accept this swap"
              : "Accept these dates"}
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
        {swap.sent ? "Withdraw request" : "Decline"}
      </ActionButton>
    </div>
  );
}
