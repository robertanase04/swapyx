"use client";

import { Coins, Lock, PenLine, Star } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Pill, actionClass } from "@/components/account/ui";
import { HomeCover } from "@/components/brand/home-cover";
import type { CoverScene } from "@/modules/listings";

export type HistoryItem = {
  id: string;
  /** "both" in a swap of homes. */
  role: "host" | "guest" | "both";
  title: string;
  /** Where and when, one line per stay. */
  lines: string[];
  points: number | null;
  year: number;
  cover: CoverScene;
  otherName: string;
  /** Stars they gave, once both reviews are public. */
  received: number | null;
  canReview: boolean;
  theirsWritten: boolean;
  closesOn: string;
};

const roleLabels = {
  host: "roleHost",
  guest: "roleGuest",
  both: "roleBoth",
} as const;
const filters = ["all", "guest", "host"] as const;

export function HistoryList({ items }: { items: HistoryItem[] }) {
  const t = useTranslations("history");
  const controls = useTranslations("controls");
  const format = useFormatter();
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const shown = items.filter(
    (item) => filter === "all" || item.role === filter || item.role === "both",
  );
  const years = [...new Set(shown.map((item) => item.year))];

  return (
    <>
      <div
        role="radiogroup"
        aria-label={controls("show")}
        className="mb-6 flex gap-2"
      >
        {filters.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={filter === option}
            onClick={() => setFilter(option)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
              filter === option
                ? "border-ink bg-ink text-white"
                : "bg-card hover:border-ink/40",
            )}
          >
            {option === "all"
              ? controls("all")
              : t(option === "guest" ? "asGuest" : "asHost")}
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
                    <Pill tone={item.role === "guest" ? "accent" : "brand"}>
                      {t(roleLabels[item.role])}
                    </Pill>
                    <p className="mt-1.5 font-display text-lg font-semibold">
                      {item.title}
                    </p>
                    {item.lines.map((line) => (
                      <p key={line} className="text-sm text-muted-foreground">
                        {line}
                      </p>
                    ))}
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
                          {format.number(Math.abs(item.points))}
                        </span>
                      )}
                      {item.received !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Star className="size-4 fill-ink" aria-hidden />{" "}
                          {t("received", {
                            stars: format.number(item.received, {
                              minimumFractionDigits: 1,
                            }),
                          })}
                        </span>
                      )}
                      {item.canReview && (
                        <Link
                          href={`/account/history/${item.id}/review`}
                          className={actionClass("primary", "px-3 py-1.5")}
                        >
                          <PenLine className="size-4" aria-hidden />{" "}
                          {t("write")}
                        </Link>
                      )}
                    </div>
                    {item.canReview && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
                        {item.theirsWritten
                          ? t("theirsWritten", {
                              name: item.otherName,
                              date: item.closesOn,
                            })
                          : t("open", { date: item.closesOn })}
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
