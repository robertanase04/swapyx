"use client";

import { useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { actionFailed } from "@/lib/action-failed";
import type { ActionResult } from "@/lib/action-result";
import { closeByHand, match } from "@/modules/withdrawals";

export function Handle({
  withdrawalId,
  purchases,
}: {
  withdrawalId: string;
  purchases: { id: string; title: string; note: string }[];
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult>) =>
    start(async () => {
      const result = await action().catch(actionFailed);
      setError(result.ok ? null : result.error);
    });
  const noteId = `note-${withdrawalId}`;

  return (
    <div className="mt-5 space-y-5">
      {purchases.length > 0 ? (
        <ul className="divide-y rounded-xl border">
          {purchases.map((purchase) => (
            <li
              key={purchase.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="font-semibold">{purchase.title}</p>
                <p className="text-sm text-muted-foreground">{purchase.note}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => match(withdrawalId, purchase.id))}
                className={actionClass("primary")}
              >
                It&apos;s this one
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          We found no purchase they could withdraw from when they sent this.
        </p>
      )}
      <div>
        <label htmlFor={noteId} className="text-sm font-medium">
          Or close it: what did you do, or why is there nothing to do?
        </label>
        <textarea
          id={noteId}
          rows={2}
          maxLength={2000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <p className="mt-1 text-sm text-muted-foreground">
          Only our team reads this. Answer the member by e-mail yourself.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => closeByHand(withdrawalId, note))}
          className={actionClass("outline", "mt-3")}
        >
          Close it
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
