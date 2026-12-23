"use client";

import { Dialog } from "radix-ui";
import { useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { actionFailed } from "@/lib/action-failed";
import type { ActionResult } from "@/lib/action-result";
import { keepAccount, startClosing } from "@/modules/account";

function useAction(action: () => Promise<ActionResult>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const result = await action().catch(actionFailed);
      setError(result.ok ? null : result.error);
    });
  return { error, pending, run };
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Says what this member would lose before they close their account. */
export function CloseAccount({
  days,
  stays,
  requests,
  points,
  hasMembership,
  membershipEnds,
  pastDue,
}: {
  days: number;
  /** Agreed swaps that would be cancelled. */
  stays: number;
  requests: number;
  points: number;
  hasMembership: boolean;
  membershipEnds: string | null;
  pastDue: boolean;
}) {
  const { error, pending, run } = useAction(startClosing);
  const effects = [
    "Your profile and homes are hidden from other members.",
    stays > 0 &&
      `${count(stays, "confirmed swap")} will be cancelled, and the other members told. A stay that has started goes on.`,
    requests > 0 && `${count(requests, "open request")} will be closed.`,
    hasMembership &&
      (membershipEnds && !pastDue
        ? `Your membership won't renew. It ends on ${membershipEnds}, or with your account if that is sooner.`
        : "Your membership ends, and nothing more is charged."),
    points > 0 &&
      `Your ${points.toLocaleString("en")} points end with your account.`,
  ].filter((effect) => typeof effect === "string");

  return (
    <Dialog.Root>
      <Dialog.Trigger className={actionClass("dangerOutline")}>
        Close my account
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-card p-6 shadow-lift">
          <Dialog.Title className="font-display text-xl font-semibold">
            Close your account?
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-muted-foreground">
            You can change your mind for {days} days. This happens now:
          </Dialog.Description>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
            {effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
          {stays + requests > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Cancelled swaps and requests don&apos;t come back if you keep your
              account.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close className={actionClass()}>Keep it</Dialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={run}
              className={actionClass("danger")}
            >
              {pending ? "Closing…" : "Close my account"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function KeepAccount() {
  const { error, pending, run } = useAction(keepAccount);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={run}
        className={actionClass("primary")}
      >
        {pending ? "One moment…" : "Keep my account"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
