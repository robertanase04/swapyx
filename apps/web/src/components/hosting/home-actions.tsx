"use client";

import { actionFailed } from "@/lib/action-failed";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import type { ActionResult } from "@/lib/action-result";
import { pause, publish, remove } from "@/modules/hosting";

function useHomeAction(listingId: string) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (
    action: (listingId: string) => Promise<ActionResult>,
    then?: () => void,
  ) =>
    start(async () => {
      const result = await action(listingId).catch(actionFailed);
      setError(result.ok ? null : result.error);
      if (result.ok) then?.();
    });
  return { error, pending, run };
}

export function PublishButton({
  listingId,
  label,
  disabled,
  className,
}: {
  listingId: string;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const { error, pending, run } = useHomeAction(listingId);
  return (
    <div>
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => run(publish)}
        className={actionClass("primary", cn("h-12 px-6 text-base", className))}
      >
        {pending ? "Publishing…" : label}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function PauseButton({ listingId }: { listingId: string }) {
  const { error, pending, run } = useHomeAction(listingId);
  return (
    <div className="text-right">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(pause)}
        className={actionClass()}
      >
        {pending ? "Pausing…" : "Pause"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function RemoveButton({
  listingId,
  name,
}: {
  listingId: string;
  name: string;
}) {
  const router = useRouter();
  const { error, pending, run } = useHomeAction(listingId);
  return (
    <Dialog.Root>
      <Dialog.Trigger className={actionClass("dangerOutline")}>
        Remove
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-6 shadow-lift">
          <Dialog.Title className="font-display text-xl font-semibold">
            Remove {name}?
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-muted-foreground">
            Its page, photos and calendar go away for good. Past stays and
            reviews stay in your history. If you only need a break, pause it
            instead.
          </Dialog.Description>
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
              onClick={() =>
                // The editor of a removed home is "not found": leave first.
                run(remove, () => router.replace("/account/homes"))
              }
              className={actionClass("danger")}
            >
              {pending ? "Removing…" : "Remove"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
