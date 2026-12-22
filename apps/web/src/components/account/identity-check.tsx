"use client";

import { Camera, Video } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import type { ActionResult } from "@/lib/action-result";
import {
  BIOMETRIC_CONSENT,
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
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const boxId = useId();

  const run = (
    action: () => Promise<ActionResult | { ok: true; url: string }>,
  ) =>
    start(async () => {
      const result = await action().catch(() => null);
      setError(
        result?.ok
          ? null
          : (result?.error ?? "Check your connection and try again."),
      );
      if (result?.ok && "url" in result) window.location.assign(result.url);
    });

  const problem = error && (
    <p role="alert" className="mt-3 text-sm text-destructive">
      {error}
    </p>
  );
  const photos = photosUntil && (
    <p className="mt-3 text-sm text-muted-foreground">
      Stripe deletes your photos for us on {photosUntil}.{" "}
      <button
        type="button"
        disabled={pending}
        onClick={() => run(deletePhotos)}
        className="font-medium text-foreground underline underline-offset-4 disabled:opacity-50"
      >
        {stage === "verified" || stage === "failed"
          ? "Delete them now"
          : "Cancel and delete them now"}
      </button>
    </p>
  );

  if (stage === "verified" || stage === "checking") {
    return (
      <>
        {stage === "checking" && (
          <p className="mt-3 text-sm">
            Your photos are being checked. This usually takes a few minutes, and
            we e-mail you the result.
          </p>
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
        <p className="mt-3 text-sm">
          You started this check but didn&apos;t finish.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => startCheck(false))}
            className={actionClass("primary")}
          >
            Continue
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(askForVideoCall)}
            className={actionClass("outline")}
          >
            Ask for a video call instead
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
          We&apos;ll e-mail you to agree on a time for the call. Have your ID
          with you. If you change your mind, you can do the selfie check below.
        </p>
      )}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section className="flex flex-col rounded-xl border p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <Camera className="size-4 text-primary" aria-hidden /> ID and selfie
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            A few minutes, on Stripe&apos;s page. Your phone works best. Stripe
            keeps the photos for us for {KEEP_PHOTOS_DAYS} days, then deletes
            them.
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
            <span>{BIOMETRIC_CONSENT.text}</span>
          </label>
          <p className="mt-2 mb-4 pl-7 text-xs text-muted-foreground">
            You can take this back at any time. Stripe also keeps face
            measurements for up to a year to prevent fraud, on its own
            responsibility.{" "}
            <Link
              href="/legal/privacy#identity"
              className="underline underline-offset-4"
            >
              How this works
            </Link>
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              agreed
                ? run(() => startCheck(true))
                : setError("Tick the box above to continue.")
            }
            className={actionClass("primary", "mt-auto")}
          >
            {stage === "failed" ? "Try again" : "Start"}
          </button>
        </section>
        {stage !== "call" && (
          <section className="flex flex-col rounded-xl border p-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Video className="size-4 text-primary" aria-hidden /> Video call
            </h3>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              No selfie and no face matching. Show your ID to a person at Swapyx
              in a short call. We don&apos;t record it or keep a picture. You
              get the same badge.
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(askForVideoCall)}
              className={actionClass("outline", "mt-auto")}
            >
              Ask for a call
            </button>
          </section>
        )}
      </div>
      {photos}
      {problem}
    </>
  );
}
