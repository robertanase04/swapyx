"use client";

import { ArrowLeftRight, Coins } from "lucide-react";
import type { SwapPoints } from "@swapyx/validation";
import { SERVICE_FEE_PERCENT } from "@swapyx/validation";
import { useId } from "react";
import { cn } from "cn";

/** In a swap: settle the difference between the two stays, or waive it. */
export function DifferenceChoice({
  otherName,
  difference,
  viewerPays,
  settle,
  onChange,
  className,
}: {
  otherName: string;
  difference: SwapPoints;
  viewerPays: boolean;
  settle: boolean;
  onChange: (settle: boolean) => void;
  className?: string;
}) {
  const name = useId();
  if (difference.total === 0) {
    return (
      <p
        className={cn(
          "rounded-xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground",
          className,
        )}
      >
        Both stays are worth the same, so no points change hands.
      </p>
    );
  }
  const total = difference.total.toLocaleString("en");
  const net = difference.difference.toLocaleString("en");
  const options = [
    {
      value: true,
      icon: Coins,
      label: "Settle the difference",
      hint: viewerPays
        ? `Your stay is worth ${net} points more. You pay ${total}, with the ${SERVICE_FEE_PERCENT}% service fee.`
        : `${otherName}'s stay is worth ${net} points more. ${otherName} pays, and you get ${net} points.`,
    },
    {
      value: false,
      icon: ArrowLeftRight,
      label: "Straight swap",
      hint: "No points change hands, whatever the difference.",
    },
  ];
  return (
    <fieldset className={className}>
      <legend className="text-xs font-semibold">Points</legend>
      <div className="mt-1 space-y-2">
        {options.map(({ value, icon: Icon, label, hint }) => (
          <label
            key={label}
            className={cn(
              "flex cursor-pointer gap-3 rounded-xl px-4 py-3 text-sm ring-1 transition has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              settle === value
                ? "bg-primary-soft/60 ring-2 ring-primary"
                : "ring-border hover:ring-input",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={settle === value}
              onChange={() => onChange(value)}
              className="sr-only"
            />
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="mt-0.5 block text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
