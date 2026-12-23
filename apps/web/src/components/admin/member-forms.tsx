"use client";

import {
  REPORT_CATEGORIES,
  reportCategoryLabels,
  type ReportCategory,
} from "@swapyx/validation";
import { type SubmitEvent, useRef, useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { actionFailed } from "@/lib/action-failed";
import type { ActionResult } from "@/lib/action-result";
import { changePoints, startCase, unverifyHome } from "@/modules/admin";
import { fieldClass } from "./ui";

function useStaffForm(
  send: (data: FormData) => Promise<ActionResult>,
  then?: (form: HTMLFormElement) => void,
) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    start(async () => {
      const result = await send(data).catch(actionFailed);
      setError(result.ok ? null : result.error);
      if (result.ok) then?.(form);
    });
  }
  const problem = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
  return { onSubmit, pending, problem };
}

export function PointsForm({ memberId }: { memberId: string }) {
  // The same until it went through, so that sending twice counts once.
  const requestId = useRef<string | null>(null);
  const { onSubmit, pending, problem } = useStaffForm(
    (data) => {
      requestId.current ??= crypto.randomUUID();
      return changePoints({
        memberId,
        amount: Number(data.get("amount")),
        reason: String(data.get("reason") ?? ""),
        requestId: requestId.current,
      });
    },
    (form) => {
      requestId.current = null;
      form.reset();
    },
  );
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[130px_1fr]">
        <div>
          <label htmlFor="amount" className="text-sm font-medium">
            Points
          </label>
          <input
            id="amount"
            name="amount"
            type="number"
            step={1}
            required
            aria-describedby="points-hint"
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="reason" className="text-sm font-medium">
            Why, shown in their history
          </label>
          <input
            id="reason"
            name="reason"
            required
            maxLength={200}
            className={fieldClass}
          />
        </div>
      </div>
      <p id="points-hint" className="text-sm text-muted-foreground">
        500 gives them points, -500 takes them.
      </p>
      {problem}
      <button type="submit" disabled={pending} className={actionClass()}>
        {pending ? "Saving…" : "Change their points"}
      </button>
    </form>
  );
}

export function UnverifyButton({ listingId }: { listingId: string }) {
  const [open, setOpen] = useState(false);
  const { onSubmit, pending, problem } = useStaffForm(
    (data) => unverifyHome(listingId, String(data.get("reason") ?? "")),
    () => setOpen(false),
  );
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 text-sm font-medium underline underline-offset-2"
      >
        Take the verification back
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3">
      <div>
        <label htmlFor={`why-${listingId}`} className="text-sm font-medium">
          Why, sent to the owner
        </label>
        <textarea
          id={`why-${listingId}`}
          name="reason"
          rows={3}
          autoFocus
          className={fieldClass}
        />
        <p className="mt-1 text-sm text-muted-foreground">
          Bonus points they got for it stay. You can take them under Points.
        </p>
      </div>
      {problem}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className={actionClass("danger")}
        >
          Take it back
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={actionClass("ghost")}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function CaseForm({
  memberId,
  homes,
}: {
  memberId: string;
  homes: { id: string; title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const { onSubmit, pending, problem } = useStaffForm((data) =>
    startCase({
      memberId,
      listingId: String(data.get("home") ?? "") || null,
      category: String(data.get("category")) as ReportCategory,
      explanation: String(data.get("explanation") ?? ""),
    }),
  );
  return (
    <div className="mt-5 border-t pt-4">
      <p className="text-sm text-muted-foreground">
        To warn them, hide a home or suspend the account, open a case. You
        decide it like a report, and they get your reasons.
      </p>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={actionClass("outline", "mt-3")}
        >
          Open a case
        </button>
      ) : (
        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="category" className="text-sm font-medium">
              What it is about
            </label>
            <select id="category" name="category" className={fieldClass}>
              {REPORT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {reportCategoryLabels[category]}
                </option>
              ))}
            </select>
          </div>
          {homes.length > 0 && (
            <div>
              <label htmlFor="home" className="text-sm font-medium">
                Which home
              </label>
              <select id="home" name="home" className={fieldClass}>
                <option value="">None, it&apos;s about the member</option>
                {homes.map((home) => (
                  <option key={home.id} value={home.id}>
                    {home.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="explanation" className="text-sm font-medium">
              What you found, only for the team
            </label>
            <textarea
              id="explanation"
              name="explanation"
              rows={4}
              className={fieldClass}
            />
          </div>
          {problem}
          <button
            type="submit"
            disabled={pending}
            className={actionClass("primary")}
          >
            {pending ? "Opening…" : "Open the case"}
          </button>
        </form>
      )}
    </div>
  );
}
