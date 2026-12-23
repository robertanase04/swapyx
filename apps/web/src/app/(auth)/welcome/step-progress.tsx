import { useTranslations } from "next-intl";
import { cn } from "cn";

export function StepProgress({
  current,
  total,
}: {
  current: number;
  total: number;
}) {
  const t = useTranslations("welcome");
  return (
    <div className="mb-8">
      <p className="text-sm font-semibold text-primary">
        {t("progress", { current, total })}
      </p>
      <div aria-hidden className="mt-2 flex gap-1.5">
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              index < current ? "bg-primary" : "bg-border",
            )}
          />
        ))}
      </div>
    </div>
  );
}
