import {
  CalendarRange,
  Coins,
  MessageCircle,
  ArrowLeftRight,
  Check,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { Avatar } from "@/components/app/avatar";
import { SwapPair } from "@/components/app/swap-pair";
import {
  getListing,
  myHome,
  swaps,
  type Swap,
  type SwapStatus,
} from "@/modules/listings";

export const metadata: Metadata = { title: "Your swaps · Swapyx" };

const steps: { status: SwapStatus; label: string }[] = [
  { status: "requested", label: "Requested" },
  { status: "agreed", label: "Dates agreed" },
  { status: "confirmed", label: "Confirmed" },
  { status: "completed", label: "Stayed" },
];

const statusChip: Record<SwapStatus, { label: string; className: string }> = {
  requested: {
    label: "Waiting for an answer",
    className: "bg-accent-soft text-ink",
  },
  agreed: {
    label: "Waiting to confirm",
    className: "bg-warning-soft text-warning",
  },
  confirmed: { label: "Confirmed", className: "bg-success-soft text-success" },
  completed: {
    label: "Completed",
    className: "bg-secondary text-muted-foreground",
  },
};

function Stepper({ status }: { status: SwapStatus }) {
  const current = steps.findIndex((step) => step.status === status);
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {steps.map((step, index) => {
        const done = index <= current;
        return (
          <li key={step.status} className="flex flex-1 items-center gap-2">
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
                "hidden text-xs font-medium lg:inline",
                !done && "text-muted-foreground",
              )}
            >
              {step.label}
            </span>
            <span className="sr-only">
              {done ? `${step.label}, done` : step.label}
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

function SwapCard({ swap }: { swap: Swap }) {
  const listing = getListing(swap.listingId)!;
  const incoming = swap.direction === "incoming";
  const chip = statusChip[swap.status];

  return (
    <article className="grid gap-5 rounded-2xl bg-card p-4 shadow-card sm:p-5 md:grid-cols-[minmax(0,300px)_1fr]">
      <Link href={`/homes/${listing.id}`} aria-label={`${listing.city} home`}>
        {swap.type === "swap" ? (
          <SwapPair mine={myHome} theirs={listing} size="sm" />
        ) : (
          <SwapPair
            mine={myHome}
            theirs={listing}
            size="sm"
            className="[&>div:first-child]:opacity-40"
          />
        )}
      </Link>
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
          <span className="text-xs text-muted-foreground">
            Updated {swap.updated}
          </span>
        </div>
        <h3 className="mt-2 font-display text-xl font-semibold">
          {incoming
            ? `${listing.host.name} wants your ${myHome.city} home`
            : `Your stay in ${listing.city}`}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CalendarRange className="size-4" aria-hidden />
            {swap.dates} · {swap.nights} nights
          </span>
          <span className="inline-flex items-center gap-1.5">
            {swap.type === "swap" ? (
              <>
                <ArrowLeftRight className="size-4" aria-hidden /> Direct swap
              </>
            ) : (
              <>
                <Coins className="size-4" aria-hidden />
                {(swap.nights * listing.pointsPerNight).toLocaleString(
                  "en",
                )}{" "}
                points
              </>
            )}
          </span>
        </p>
        <div className="mt-3 flex gap-3 rounded-xl bg-secondary/60 p-3">
          <Avatar
            initials={listing.host.initials}
            tone={listing.host.tone}
            className="size-8 text-xs"
          />
          <p className="text-sm leading-relaxed">{swap.note}</p>
        </div>
        <div className="mt-4">
          <Stepper status={swap.status} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {incoming && swap.status === "requested" ? (
            <>
              <button
                type="button"
                className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Accept these dates
              </button>
              <button
                type="button"
                className="rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-secondary"
              >
                Suggest other dates
              </button>
              <button
                type="button"
                className="rounded-xl px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-secondary"
              >
                Decline
              </button>
            </>
          ) : (
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-secondary"
            >
              <MessageCircle className="size-4" aria-hidden /> Message{" "}
              {listing.host.name}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function SwapsPage() {
  const groups = [
    {
      title: "Needs your answer",
      items: swaps.filter(
        (s) => s.direction === "incoming" && s.status === "requested",
      ),
    },
    {
      title: "In progress",
      items: swaps.filter(
        (s) =>
          s.status === "agreed" ||
          (s.direction === "sent" && s.status === "requested"),
      ),
    },
    {
      title: "Coming up",
      items: swaps.filter((s) => s.status === "confirmed"),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <main className="mx-auto w-full max-w-5xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Your swaps
      </h1>
      <p className="mt-2 text-lg text-muted-foreground">
        Requests, plans and stays, in one place.
      </p>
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
    </main>
  );
}
