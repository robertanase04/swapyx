"use client";

import { useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { actionFailed } from "@/lib/action-failed";
import type { ActionResult } from "@/lib/action-result";
import { fieldClass } from "./ui";

/** Yes at once; no only with a reason, which the member reads. */
export function AnswerForm({
  id,
  answer,
  yes,
  no,
  hint,
}: {
  id: string;
  answer: (input: {
    id: string;
    passed: boolean;
    reason: string;
  }) => Promise<ActionResult>;
  yes: string;
  no: string;
  hint: string;
}) {
  const [refusing, setRefusing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = (passed: boolean, reason = "") =>
    start(async () => {
      const result = await answer({ id, passed, reason }).catch(actionFailed);
      setError(result.ok ? null : result.error);
    });

  return (
    <div>
      {refusing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            send(false, String(data.get("reason") ?? ""));
          }}
        >
          <label htmlFor={`reason-${id}`} className="text-sm font-medium">
            Why not, sent to the member
          </label>
          <textarea
            id={`reason-${id}`}
            name="reason"
            rows={4}
            autoFocus
            aria-describedby={`hint-${id}`}
            className={fieldClass}
          />
          <p id={`hint-${id}`} className="mt-1 text-sm text-muted-foreground">
            {hint}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className={actionClass("danger")}
            >
              {no}
            </button>
            <button
              type="button"
              onClick={() => {
                setRefusing(false);
                setError(null);
              }}
              className={actionClass("ghost")}
            >
              Back
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => send(true)}
            className={actionClass("primary")}
          >
            {yes}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setRefusing(true)}
            className={actionClass("dangerOutline")}
          >
            {no}…
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
