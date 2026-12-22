"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/action-result";

/** Runs a server action and shows, under the button, why it was refused. */
export function ActionButton({
  action,
  children,
  className,
  label,
}: {
  action: () => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  /** For buttons that show only an icon. */
  label?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        aria-label={label}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await action().catch(() => null);
            setError(
              !result
                ? "Check your connection and try again."
                : result.ok
                  ? null
                  : result.error,
            );
          })
        }
        className={className}
      >
        {children}
      </button>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
