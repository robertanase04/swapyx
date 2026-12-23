"use client";

import { Camera, Video } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import type { ActionResult } from "@/lib/action-result";
import { useActionFailed } from "@/lib/use-action-failed";
import {
  KEEP_PHOTOS_DAYS,
  askForVideoCall,
  deletePhotos,
  startCheck,
} from "@/modules/identity";

/** How far the member is with the check of their ID. */
export type IdentityStage =
  | "none"
  | "unfinished"
  | "checking"
  | "failed"
  /** Waiting for a video call. */
  | "call"
  | "verified";

export function IdentityCheck({
  canStart,
  stage,
  photosUntil,
}: {
  canStart: boolean;
  stage: IdentityStage;
  /** The day Stripe deletes the photos; null if there are none. */
  photosUntil: string | null;
}) {
  const t = useTranslations("identity");
  const purchase = useTranslations("purchase");
  const actionFailed = useActionFailed();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const boxId = useId();

  const run = (
    action: () => Promise<ActionResult | { ok: true; url: string }>,
  ) =>
    start(async () => {
      const result = await action().catch(actionFailed);
      setError(result.ok ? null : result.error);
      if (result.ok && "url" in result) window.location.assign(result.url);
    });

  const problem = error && (
    <p role="alert" className="mt-3 text-sm text-destructive">
      {error}
    </p>
  );
  const photos = photosUntil && (
    <p className="mt-3 text-sm text-muted-foreground">
      {t.rich(
        stage === "verified" || stage === "failed"
          ? "photosUntil"
          : "photosUntilCancel",
        {
          date: photosUntil,
          button: (words) => (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(deletePhotos)}
              className="font-medium text-foreground underline underline-offset-4 disabled:opacity-50"
            >
              {words}
            </button>
          ),
        },
      )}
    </p>
  );

  if (stage === "verified" || stage === "checking") {
    return (
      <>
        {stage === "checking" && (
          <p className="mt-3 text-sm">{t("checking")}</p>
        )}
        {photos}
        {problem}
      </>
    );
  }
  if (!canStart) {
    return (
      <>
        {photos}
        {problem}
      </>
    );
  }
  if (stage === "unfinished") {
    return (
      <>
        <p className="mt-3 text-sm">{t("unfinished")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => startCheck(false))}
            className={actionClass("primary")}
          >
            {t("continue")}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(askForVideoCall)}
            className={actionClass("outline")}
          >
            {t("callInstead")}
          </button>
        </div>
        {photos}
        {problem}
      </>
    );
  }
  return (
    <>
      {stage === "call" && (
        <p className="mt-3 rounded-xl bg-primary-soft p-4 text-sm">
          {t("callAsked")}
        </p>
      )}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section className="flex flex-col rounded-xl border p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <Camera className="size-4 text-primary" aria-hidden /> {t("selfie")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("selfieBody", { days: KEEP_PHOTOS_DAYS })}
          </p>
          <label
            htmlFor={boxId}
            className="mt-3 flex cursor-pointer items-start gap-3 text-sm"
          >
            <input
              id={boxId}
              type="checkbox"
              checked={agreed}
              onChange={(event) => {
                setAgreed(event.target.checked);
                setError(null);
              }}
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span>{t("consent")}</span>
          </label>
          <p className="mt-2 mb-4 pl-7 text-xs text-muted-foreground">
            {t.rich("takeBack", {
              link: (words) => (
                <Link
                  href="/legal/privacy#identity"
                  className="underline underline-offset-4"
                >
                  {words}
                </Link>
              ),
            })}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              agreed
                ? run(() => startCheck(true))
                : setError(purchase("tickBox"))
            }
            className={actionClass("primary", "mt-auto")}
          >
            {t(stage === "failed" ? "again" : "start")}
          </button>
        </section>
        {stage !== "call" && (
          <section className="flex flex-col rounded-xl border p-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Video className="size-4 text-primary" aria-hidden /> {t("call")}
            </h3>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              {t("callBody")}
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(askForVideoCall)}
              className={actionClass("outline", "mt-auto")}
            >
              {t("askCall")}
            </button>
          </section>
        )}
      </div>
      {photos}
      {problem}
    </>
  );
}
