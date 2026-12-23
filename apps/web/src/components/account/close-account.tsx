"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import type { ActionResult } from "@/lib/action-result";
import { useActionFailed } from "@/lib/use-action-failed";
import { keepAccount, startClosing } from "@/modules/account";

function useAction(action: () => Promise<ActionResult>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const actionFailed = useActionFailed();
  const run = () =>
    start(async () => {
      const result = await action().catch(actionFailed);
      setError(result.ok ? null : result.error);
    });
  return { error, pending, run };
}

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
  const t = useTranslations("closeAccount");
  const { error, pending, run } = useAction(startClosing);
  const effects = [
    t("hidden"),
    stays > 0 && t("stays", { count: stays }),
    requests > 0 && t("requests", { count: requests }),
    hasMembership &&
      (membershipEnds && !pastDue
        ? t("membershipUntil", { date: membershipEnds })
        : t("membershipNow")),
    points > 0 && t("points", { points }),
  ].filter((effect) => typeof effect === "string");

  return (
    <Dialog.Root>
      <Dialog.Trigger className={actionClass("dangerOutline")}>
        {t("close")}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-card p-6 shadow-lift">
          <Dialog.Title className="font-display text-xl font-semibold">
            {t("title")}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-muted-foreground">
            {t("intro", { days })}
          </Dialog.Description>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
            {effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
          {stays + requests > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              {t("noReturn")}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close className={actionClass()}>{t("keepIt")}</Dialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={run}
              className={actionClass("danger")}
            >
              {t(pending ? "closing" : "close")}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function KeepAccount() {
  const t = useTranslations("closeAccount");
  const { error, pending, run } = useAction(keepAccount);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={run}
        className={actionClass("primary")}
      >
        {t(pending ? "moment" : "keep")}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
