"use client";

import { actionFailed } from "@/lib/action-failed";
import { useId, useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { cancelSwap } from "@/modules/swaps";

/** Cancelling a confirmed swap, with the reason the other member reads. */
export function CancelSwap({
  exchangeId,
  otherName,
  forPoints,
}: {
  exchangeId: string;
  otherName: string;
  forPoints: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fieldId = useId();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={actionClass("ghost", "py-2.5 text-muted-foreground")}
      >
        Cancel swap
      </button>
    );
  }
  return (
    <form
      className="w-full rounded-xl border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!reason.trim()) return setError(`Tell ${otherName} why.`);
        setError(null);
        start(async () => {
          const result = await cancelSwap(exchangeId, reason).catch(
            actionFailed,
          );
          if (!result.ok) {
            setError(result.error);
          }
        });
      }}
    >
      <label htmlFor={fieldId} className="text-sm font-semibold">
        Why are you cancelling?
      </label>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {otherName} will read this. The dates open again
        {forPoints
          ? ", points go back to whoever paid them, and so does any money paid for points for this stay."
          : " in both calendars."}
      </p>
      <textarea
        id={fieldId}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={2}
        maxLength={1000}
        className="mt-2 w-full rounded-xl border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      {error && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className={actionClass("primary", "py-2.5")}
        >
          {pending ? "Cancelling…" : "Cancel this swap"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={actionClass("ghost", "py-2.5")}
        >
          Keep it
        </button>
      </div>
    </form>
  );
}
