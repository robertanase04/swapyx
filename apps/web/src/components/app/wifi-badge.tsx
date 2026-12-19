import { Wifi } from "lucide-react";
import { cn } from "cn";

/** Measured Wi-Fi speed. 100 Mbps and up counts as fast for video calls. */
export function WifiBadge({
  mbps,
  className,
}: {
  mbps: number;
  className?: string;
}) {
  const fast = mbps >= 100;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        fast ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
        className,
      )}
    >
      <Wifi className="size-3.5" aria-hidden />
      {mbps} Mbps
    </span>
  );
}
