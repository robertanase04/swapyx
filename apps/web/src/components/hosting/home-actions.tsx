"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import type { ActionResult } from "@/lib/action-result";
import { useActionFailed } from "@/lib/use-action-failed";
import { pause, publish, remove } from "@/modules/hosting";

function useHomeAction(listingId: string) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const actionFailed = useActionFailed();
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
  const t = useTranslations("publishing");
  const { error, pending, run } = useHomeAction(listingId);
  return (
    <div>
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => run(publish)}
        className={actionClass("primary", cn("h-12 px-6 text-base", className))}
      >
        {pending ? t("publishing") : label}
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
  const t = useTranslations("publishing");
  const { error, pending, run } = useHomeAction(listingId);
  return (
    <div className="text-right">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(pause)}
        className={actionClass()}
      >
        {t(pending ? "pausing" : "pause")}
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
  const t = useTranslations("publishing");
  const router = useRouter();
  const { error, pending, run } = useHomeAction(listingId);
  return (
    <Dialog.Root>
      <Dialog.Trigger className={actionClass("dangerOutline")}>
        {t("remove")}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-6 shadow-lift">
          <Dialog.Title className="font-display text-xl font-semibold">
            {t("removeAsk", { name })}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-muted-foreground">
            {t("removeWarning")}
          </Dialog.Description>
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close className={actionClass()}>{t("keep")}</Dialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                // The editor of a removed home is "not found": leave first.
                run(remove, () => router.replace("/account/homes"))
              }
              className={actionClass("danger")}
            >
              {t(pending ? "removing" : "remove")}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
