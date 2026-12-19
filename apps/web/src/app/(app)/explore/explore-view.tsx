"use client";

import {
  ArrowLeftRight,
  CalendarRange,
  Coins,
  DoorClosed,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { HomeCard } from "@/components/app/home-card";
import { SwapPair } from "@/components/app/swap-pair";
import type { Listing } from "@/modules/listings";

type Length = "any" | "short" | "month" | "long";

const lengths: { id: Length; label: string; fits: (l: Listing) => boolean }[] =
  [
    { id: "any", label: "Any length", fits: () => true },
    { id: "short", label: "2–4 weeks", fits: (l) => l.stay.minWeeks <= 4 },
    {
      id: "month",
      label: "1–2 months",
      fits: (l) => l.stay.minWeeks <= 8 && l.stay.maxWeeks >= 4,
    },
    { id: "long", label: "3 months+", fits: (l) => l.stay.maxWeeks >= 12 },
  ];

type FilterId = "match" | "fast" | "points" | "office";

const filters: {
  id: FilterId;
  label: string;
  icon: typeof Wifi;
  test: (l: Listing, city: string) => boolean;
}[] = [
  {
    id: "match",
    label: "Wants your city",
    icon: ArrowLeftRight,
    test: (l, city) => l.wantsToVisit.includes(city),
  },
  {
    id: "fast",
    label: "Wi-Fi 200+ Mbps",
    icon: Wifi,
    test: (l) => l.wifiMbps >= 200,
  },
  {
    id: "points",
    label: "Points accepted",
    icon: Coins,
    test: (l) => l.swapTypes.includes("points"),
  },
  {
    id: "office",
    label: "Room with a door",
    icon: DoorClosed,
    test: (l) => /office|study|cabin/i.test(l.workspace),
  },
];

type Sort = "recommended" | "wifi" | "points";

export function ExploreView({
  listings,
  myHome,
  userName,
}: {
  listings: Listing[];
  myHome: Listing;
  userName: string;
}) {
  const [query, setQuery] = useState("");
  const [length, setLength] = useState<Length>("any");
  const [active, setActive] = useState<Set<FilterId>>(new Set());
  const [sort, setSort] = useState<Sort>("recommended");

  const matches = listings.filter(
    (l) =>
      l.wantsToVisit.includes(myHome.city) &&
      myHome.wantsToVisit.includes(l.city),
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fitsLength = lengths.find((option) => option.id === length)!.fits;
    const list = listings.filter(
      (l) =>
        (!q ||
          `${l.city} ${l.country} ${l.neighborhood}`
            .toLowerCase()
            .includes(q)) &&
        fitsLength(l) &&
        filters.every((f) => !active.has(f.id) || f.test(l, myHome.city)),
    );
    if (sort === "wifi")
      return [...list].sort((a, b) => b.wifiMbps - a.wifiMbps);
    if (sort === "points")
      return [...list].sort((a, b) => a.pointsPerNight - b.pointsPerNight);
    return list;
  }, [listings, query, length, active, sort, myHome.city]);

  const toggle = (id: FilterId) =>
    setActive((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const clear = () => {
    setQuery("");
    setLength("any");
    setActive(new Set());
  };
  const filtered = query !== "" || length !== "any" || active.size > 0;

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <section>
        <p className="text-sm font-semibold text-primary">
          Good morning, {userName}
        </p>
        <h1 className="mt-1 text-4xl leading-[1.05] font-bold tracking-[-0.03em] sm:text-5xl">
          Where will you live next?
        </h1>

        <div className="mt-6 grid gap-2 rounded-2xl bg-card p-2 shadow-card md:grid-cols-[1.4fr_1fr_auto]">
          <label className="flex items-center gap-3 rounded-xl px-4 py-3 transition focus-within:bg-secondary hover:bg-secondary/60">
            <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
            <span className="flex-1">
              <span className="block text-xs font-semibold">Where</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="City, country or neighbourhood"
                className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
            </span>
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear city"
                className="rounded-full p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </label>
          <div className="flex items-center gap-3 rounded-xl px-4 py-3 md:border-l">
            <CalendarRange
              className="size-5 shrink-0 text-primary"
              aria-hidden
            />
            <span>
              <span className="block text-xs font-semibold">When</span>
              <span className="text-base">Flexible, any time</span>
            </span>
          </div>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <Search className="size-5" aria-hidden />
            Search
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label="Length of stay"
          className="mt-4 flex gap-2 overflow-x-auto pb-1"
        >
          {lengths.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={length === option.id}
              onClick={() => setLength(option.id)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition",
                length === option.id
                  ? "border-ink bg-ink text-white"
                  : "bg-card hover:border-ink/40",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {matches.length > 0 && !filtered && (
        <section className="mt-12" aria-labelledby="matches-title">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-foreground">
                <Sparkles className="size-4 text-accent" aria-hidden />
                Two-way matches
              </p>
              <h2
                id="matches-title"
                className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
              >
                They want your city. You want theirs.
              </h2>
            </div>
          </div>
          <ul className="-mx-5 mt-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {matches.map((listing) => (
              <li
                key={listing.id}
                className="w-[85%] shrink-0 snap-start sm:w-auto"
              >
                <Link
                  href={`/homes/${listing.id}`}
                  className="block rounded-2xl bg-card p-3 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <SwapPair mine={myHome} theirs={listing} size="sm" />
                  <div className="mt-3 flex items-center justify-between gap-2 px-1">
                    <div>
                      <p className="font-display font-semibold">
                        {listing.host.name} in {listing.city}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Free {listing.available.slice(0, 3).join(", ")}
                      </p>
                    </div>
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold">
                      No points needed
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12" aria-labelledby="results-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="results-title" className="text-2xl font-bold tracking-tight">
            {filtered ? `${results.length} homes` : "All homes"}
          </h2>
          <label className="inline-flex items-center gap-2 text-sm">
            <SlidersHorizontal
              className="size-4 text-muted-foreground"
              aria-hidden
            />
            <span className="text-muted-foreground">Sort</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="rounded-lg border bg-card px-2 py-1.5 font-medium"
            >
              <option value="recommended">Recommended</option>
              <option value="wifi">Fastest Wi-Fi</option>
              <option value="points">Fewest points</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {filters.map((filter) => {
            const on = active.has(filter.id);
            const Icon = filter.icon;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(filter.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                  on
                    ? "border-primary bg-primary-soft text-primary"
                    : "bg-card hover:border-ink/40",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {filter.label}
              </button>
            );
          })}
          {filtered && (
            <button
              type="button"
              onClick={clear}
              className="px-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        {results.length > 0 ? (
          <ul className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((listing) => (
              <li key={listing.id}>
                <HomeCard listing={listing} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
            <p className="font-display text-xl font-semibold">
              No homes match yet
            </p>
            <p className="mx-auto mt-2 max-w-sm text-muted-foreground">
              Try another city or loosen a filter. New homes join every week.
            </p>
            <button
              type="button"
              onClick={clear}
              className="mt-5 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
