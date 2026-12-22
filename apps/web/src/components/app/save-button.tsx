"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";

/** Saves a home to the wishlist. Local only until accounts exist. */
export function SaveButton({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const t = useTranslations("listing");
  const [saved, setSaved] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={t(saved ? "unsave" : "save", { home: label })}
      onClick={(event) => {
        event.preventDefault();
        setSaved((value) => !value);
      }}
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-full bg-card/90 text-ink shadow-card backdrop-blur transition hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <Heart
        aria-hidden
        className={cn(
          "size-[18px] transition",
          saved && "fill-accent stroke-accent",
        )}
      />
    </button>
  );
}
