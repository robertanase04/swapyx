import {
  ArrowLeftRight,
  CalendarRange,
  Check,
  Clock,
  Coins,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { ActionButton } from "@/components/app/action-button";
import { Avatar } from "@/components/app/avatar";
import { SwapPair } from "@/components/app/swap-pair";
import { HomeCover } from "@/components/brand/home-cover";
import { ago, formatDate, formatStay, timeLeft } from "@/lib/format";
import { requireMember } from "@/modules/auth/server";
import { coverFor } from "@/modules/search";
import { acceptSwap, declineSwap, withdrawSwap } from "@/modules/swaps";
import {
  listClosedSwaps,
  listCurrentSwaps,
  type Stay,
  type Swap,
} from "@/modules/swaps/server";

export const metadata: Metadata = { title: "Your swaps · Swapyx" };

const steps = ["Requested", "Confirmed", "Stay"];

function Stepper({ swap }: { swap: Swap }) {
  const current = swap.status === "requested" ? 0 : swap.started ? 2 : 1;
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {steps.map((step, index) => {
        const done = index <= current;
        return (
          <li
            key={step}
            className="flex flex-1 items-center gap-2 last:flex-none"
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                done
                  ? "bg-primary text-white"
                  : "bg-secondary text-muted-foreground",
              )}
              aria-hidden
            >
              {index < current ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span
              className={cn(
                "text-xs font-medium",
                !done && "text-muted-foreground",
              )}
            >
              {step}
              {done && <span className="sr-only">, done</span>}
            </span>
            {index < steps.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "h-0.5 flex-1 rounded-full",
                  index < current ? "bg-primary" : "bg-secondary",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function titleOf({ status, myStay, theirStay, other, started }: Swap): string {
  if (status === "requested" && theirStay && !myStay) {
    return `${other.name} wants to stay in ${theirStay.city}`;
  }
  if (myStay && theirStay) return `Swap with ${other.name}, ${myStay.city}`;
  if (myStay) return `Your stay in ${myStay.city}`;
  return started
    ? `${other.name} is staying at your home`
    : `${other.name} stays at your home`;
}

function chipOf(swap: Swap): { label: string; className: string } {
  if (swap.status === "confirmed") {
    return {
      label: swap.started ? "Happening now" : "Confirmed",
      className: "bg-success-soft text-success",
    };
  }
  return swap.sent
    ? {
        label: `Waiting for ${swap.other.name}`,
        className: "bg-warning-soft text-warning",
      }
    : { label: "Waiting for you", className: "bg-accent-soft text-ink" };
}

function StayLine({ who, stay }: { who: string; stay: Stay }) {
  return (
    <li className="flex items-start gap-1.5">
      <CalendarRange className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <span className="font-medium text-foreground">
          {who} in {stay.city}
        </span>
        : {formatStay(stay.checkIn, stay.checkOut)} · {stay.nights} nights
      </span>
    </li>
  );
}

function SwapCard({ swap }: { swap: Swap }) {
  const { myStay, theirStay, other } = swap;
  const chip = chipOf(swap);
  const only = myStay ?? theirStay;

  return (
    <article className="grid gap-5 rounded-2xl bg-card p-4 shadow-card sm:p-5 md:grid-cols-[minmax(0,300px)_1fr]">
      {myStay && theirStay ? (
        <Link href={`/homes/${myStay.listingId}`} aria-label={myStay.title}>
          <SwapPair
            mine={{
              city: theirStay.city,
              cover: coverFor(theirStay.listingId, theirStay.photoUrl),
            }}
            theirs={{
              city: myStay.city,
              cover: coverFor(myStay.listingId, myStay.photoUrl),
            }}
            size="sm"
          />
        </Link>
      ) : only ? (
        <Link
          href={`/homes/${only.listingId}`}
          aria-label={only.title}
          className="relative block self-start"
        >
          <HomeCover
            scene={coverFor(only.listingId, only.photoUrl)}
            className={cn(
              "aspect-[16/9] w-full rounded-xl ring-2 md:aspect-[8/5]",
              myStay ? "ring-accent" : "ring-primary",
            )}
          />
          <span
            className={cn(
              "absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-semibold",
              myStay ? "bg-accent text-ink" : "bg-primary text-white",
            )}
          >
            {myStay ? "Theirs" : "Yours"} · {only.city.split("-")[0]}
          </span>
        </Link>
      ) : null}
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              chip.className,
            )}
          >
            {chip.label}
          </span>
          {swap.status === "requested" && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden />
              Expires {timeLeft(swap.expiresAt)}
            </span>
          )}
        </div>
        <h3 className="mt-2 font-display text-xl font-semibold">
          {titleOf(swap)}
        </h3>
        <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
          {myStay && <StayLine who="You" stay={myStay} />}
          {theirStay && <StayLine who={other.name} stay={theirStay} />}
          <li className="flex items-center gap-1.5">
            {swap.kind === "reciprocal" ? (
              <>
                <ArrowLeftRight className="size-4" aria-hidden /> Direct swap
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
        {swap.lastMessage && (
          <div className="mt-3 flex gap-3 rounded-xl bg-secondary/60 p-3">
            {!swap.lastMessage.mine && (
              <Avatar
                initials={other.initials}
                tone={other.tone}
                className="size-8 text-xs"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {swap.lastMessage.mine ? "You" : other.name},{" "}
                {ago(swap.lastMessage.sentAt)}
              </p>
              <p className="mt-0.5 line-clamp-3 text-sm leading-relaxed break-words">
                {swap.lastMessage.body}
              </p>
            </div>
          </div>
        )}
        <div className="mt-4">
          <Stepper swap={swap} />
        </div>
        {swap.status === "requested" && (
          <div className="mt-4 flex flex-wrap gap-2">
            {swap.sent ? (
              <ActionButton
                action={withdrawSwap.bind(null, swap.id)}
                className={actionClass("outline", "py-2.5")}
              >
                Withdraw request
              </ActionButton>
            ) : (
              <>
                <ActionButton
                  action={acceptSwap.bind(null, swap.id)}
                  className={actionClass("primary", "py-2.5")}
                >
                  Accept these dates
                </ActionButton>
                <ActionButton
                  action={declineSwap.bind(null, swap.id)}
                  className={actionClass(
                    "ghost",
                    "py-2.5 text-muted-foreground",
                  )}
                >
                  Decline
                </ActionButton>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

const closedLabels: Partial<Record<Swap["status"], string>> = {
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
  cancelled: "Cancelled",
};

export default async function SwapsPage() {
  const member = await requireMember("/swaps");
  const [current, closed] = await Promise.all([
    listCurrentSwaps(member.id),
    listClosedSwaps(member.id),
  ]);
  const groups = [
    {
      title: "Needs your answer",
      items: current.filter((s) => s.status === "requested" && !s.sent),
    },
    {
      title: "Happening now",
      items: current.filter((s) => s.status === "confirmed" && s.started),
    },
    {
      title: "Coming up",
      items: current.filter((s) => s.status === "confirmed" && !s.started),
    },
    {
      title: "Waiting for an answer",
      items: current.filter((s) => s.status === "requested" && s.sent),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <main className="mx-auto w-full max-w-5xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Your swaps
      </h1>
      <p className="mt-2 text-lg text-muted-foreground">
        Requests, plans and stays, in one place. Finished stays are in{" "}
        <Link
          href="/account/history"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          your history
        </Link>
        .
      </p>

      {groups.length === 0 && (
        <div className="mt-10 rounded-2xl border border-dashed bg-card px-5 py-12 text-center">
          <p className="font-display text-xl font-semibold">
            Nothing planned yet
          </p>
          <p className="mt-1 text-muted-foreground">
            Find a home you like and ask for the dates that suit you.
          </p>
          <Link
            href="/explore"
            className={actionClass("primary", "mt-5 px-5 py-2.5")}
          >
            Explore homes
          </Link>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.title} className="mt-10">
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            {group.title}
            <span className="rounded-full bg-secondary px-2 py-0.5 text-sm font-semibold">
              {group.items.length}
            </span>
          </h2>
          <ul className="mt-4 space-y-4">
            {group.items.map((swap) => (
              <li key={swap.id}>
                <SwapCard swap={swap} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {closed.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold tracking-tight">
            Didn&apos;t go ahead
          </h2>
          <ul className="mt-4 divide-y rounded-2xl bg-card px-4 shadow-card sm:px-5">
            {closed.map((swap) => {
              const stay = swap.myStay ?? swap.theirStay;
              return (
                <li key={swap.id} className="flex items-center gap-3 py-3.5">
                  <Avatar
                    initials={swap.other.initials}
                    tone={swap.other.tone}
                    className="size-9 text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {swap.other.name}
                      {stay && `, ${stay.city}`}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {stay && formatStay(stay.checkIn, stay.checkOut)}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold">{closedLabels[swap.status]}</p>
                    <p className="text-muted-foreground">
                      {formatDate(
                        swap.status === "expired"
                          ? swap.expiresAt
                          : swap.updatedAt,
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
