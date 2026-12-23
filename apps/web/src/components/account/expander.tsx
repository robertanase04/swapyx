"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

/** A setting whose form opens under it, for more than one plain value. */
export function Expander({
  id,
  label,
  value,
  openLabel,
  children,
}: {
  id?: string;
  label: string;
  value: React.ReactNode;
  /** What the button says while closed, such as "Change". */
  openLabel: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const t = useTranslations("controls");
  const [open, setOpen] = useState(false);
  return (
    <div
      id={id}
      className="scroll-mt-24 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium">{label}</p>
          <div className="mt-0.5 text-sm text-muted-foreground">{value}</div>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${label}: ${open ? t("cancel") : openLabel}`}
          onClick={() => setOpen((shown) => !shown)}
          className="shrink-0 text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {open ? t("cancel") : openLabel}
        </button>
      </div>
      {open && (
        <div className="mt-4 max-w-md space-y-4">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
