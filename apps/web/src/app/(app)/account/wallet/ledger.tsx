"use client";

import { ArrowDownLeft, ArrowUpRight, Gift } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";
import type { LedgerEntry } from "@/modules/account/server";

const filters = ["all", "earned", "spent"] as const;

export function Ledger({ entries }: { entries: LedgerEntry[] }) {
  const t = useTranslations("wallet");
  const controls = useTranslations("controls");
  const format = useFormatter();
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const shown = entries.filter((entry) =>
    filter === "all"
      ? true
      : filter === "spent"
        ? entry.amount < 0
        : entry.amount > 0,
  );

  return (
    <>
      <div
        role="radiogroup"
        aria-label={controls("show")}
        className="mb-4 flex gap-2"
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
                : "hover:border-ink/40",
            )}
          >
            {option === "all" ? controls("all") : t(option)}
          </button>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      )}
      <ul>
        {shown.map((entry) => {
          const Icon =
            entry.kind === "bonus"
              ? Gift
              : entry.amount > 0
                ? ArrowDownLeft
                : ArrowUpRight;
          return (
            <li
              key={entry.id}
              className="flex items-center gap-4 border-t py-3.5 first:border-t-0 first:pt-0 last:pb-0"
            >
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  entry.amount > 0
                    ? "bg-success-soft text-success"
                    : "bg-accent-soft text-ink",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{entry.label}</p>
                <p className="text-sm text-muted-foreground">{entry.detail}</p>
              </div>
              <span
                className={cn(
                  "font-display text-lg font-semibold tabular-nums",
                  entry.amount > 0 && "text-success",
                )}
              >
                {entry.amount > 0 ? "+" : "−"}
                {format.number(Math.abs(entry.amount))}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
