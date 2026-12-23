import { cn } from "cn";
import { Pill } from "@/components/account/ui";

// Only our team opens these pages: they stay in English.

export const adminPage = "mx-auto w-full max-w-6xl px-5 pt-8 pb-16 sm:px-8";
export const adminTitle = "text-3xl font-bold tracking-[-0.025em] sm:text-4xl";

export const fieldClass =
  "mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function Nothing({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-6 rounded-2xl border border-dashed bg-card px-5 py-12 text-center text-muted-foreground">
      {children}
    </p>
  );
}

export function AccountState({
  status,
}: {
  status: "active" | "suspended" | "pending_deletion";
}) {
  return (
    <Pill tone={status === "active" ? "good" : "warn"}>
      {status === "active"
        ? "Active"
        : status === "suspended"
          ? "Suspended"
          : "Closing"}
    </Pill>
  );
}

export function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-between gap-4 py-2 text-sm", className)}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}
