"use client";

import { CalendarDays } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { datesIn } from "@/lib/dates";
import { cn } from "cn";

export function MonthPicker({
  months,
  month,
}: {
  months: string[];
  month: string | null;
}) {
  const t = useTranslations("flights");
  const dates = datesIn(useLocale());
  const router = useRouter();
  const [loading, start] = useTransition();
  return (
    <label
      className={cn(
        "inline-flex items-center gap-2 rounded-full border bg-card py-2 pr-3 pl-3.5 text-sm font-medium focus-within:ring-3 focus-within:ring-ring/50",
        loading && "opacity-60",
      )}
    >
      <CalendarDays className="size-4 text-primary" aria-hidden />
      <span className="sr-only">{t("month")}</span>
      <select
        value={month ?? ""}
        onChange={(event) => {
          const next = event.target.value;
          start(() =>
            router.replace(next ? `/home?month=${next}` : "/home", {
              scroll: false,
            }),
          );
        }}
        className="bg-transparent outline-none"
      >
        <option value="">{t("anyMonth")}</option>
        {months.map((option) => (
          <option key={option} value={option}>
            {dates.month(`${option}-01`)}
          </option>
        ))}
      </select>
    </label>
  );
}
