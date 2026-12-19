import { cn } from "cn";

export function Avatar({
  initials,
  tone,
  className,
}: {
  initials: string;
  tone: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold text-white ring-2 ring-card",
        className,
      )}
      style={{ backgroundColor: tone }}
    >
      {initials}
    </span>
  );
}
