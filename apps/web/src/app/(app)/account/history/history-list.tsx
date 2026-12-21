"use client";

import { Coins, Lock, PenLine, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Pill, actionClass } from "@/components/account/ui";
import { HomeCover } from "@/components/brand/home-cover";
import type { HistoryItem } from "@/modules/account";
import type { CoverScene } from "@/modules/listings";

type Item = HistoryItem & { cover: CoverScene };

const filters = [
  { id: "all", label: "All" },
  { id: "guest", label: "As a guest" },
  { id: "host", label: "As a host" },
] as const;

export function HistoryList({ items }: { items: Item[] }) {
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const shown = items.filter(
    (item) => filter === "all" || item.role === filter,
  );
  const years = [...new Set(shown.map((item) => item.year))];

  return (
    <>
      <div role="radiogroup" aria-label="Show" className="mb-6 flex gap-2">
        {filters.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={filter === option.id}
            onClick={() => setFilter(option.id)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
              filter === option.id
                ? "border-ink bg-ink text-white"
                : "bg-card hover:border-ink/40",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {years.map((year) => (
        <section key={year} className="mb-8">
          <h2 className="mb-3 font-display text-lg font-semibold text-muted-foreground">
            {year}
          </h2>
          <ul className="space-y-3">
            {shown
              .filter((item) => item.year === year)
              .map((item) => (
                <li
                  key={item.id}
                  className="flex gap-4 rounded-2xl bg-card p-3 shadow-card sm:p-4"
                >
                  <HomeCover
                    scene={item.cover}
                    className="aspect-[4/3] w-28 shrink-0 rounded-xl sm:w-36"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={item.role === "host" ? "brand" : "accent"}>
                        {item.role === "host" ? "Hosted" : "Stayed"}
                      </Pill>
                      <span className="text-xs text-muted-foreground">
                        {item.dates} · {item.nights} nights
                      </span>
                    </div>
                    <p className="mt-1.5 font-display text-lg font-semibold">
                      {item.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {item.place}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                      {item.points !== null && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 font-semibold tabular-nums",
                            item.points > 0 && "text-success",
                          )}
                        >
                          <Coins className="size-4" aria-hidden />
                          {item.points > 0 ? "+" : "−"}
                          {Math.abs(item.points)}
                        </span>
                      )}
                      {item.reviewReceived !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Star className="size-4 fill-ink" aria-hidden />{" "}
                          {item.reviewReceived}.0 from them
                        </span>
                      )}
                      {!item.reviewGiven && item.reviewWindow && (
                        <Link
                          href={`/account/history/${item.id}/review`}
                          className={actionClass("primary", "px-3 py-1.5")}
                        >
                          <PenLine className="size-4" aria-hidden /> Write your
                          review
                        </Link>
                      )}
                    </div>
                    {!item.reviewGiven && item.reviewWindow && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
                        {item.reviewWindow.theirsWritten
                          ? `${item.other.name} has reviewed you. Write yours to read it, by ${item.reviewWindow.closesOn}.`
                          : `Open until ${item.reviewWindow.closesOn}. Neither of you sees the other's review until both are in.`}
                      </p>
                    )}
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
