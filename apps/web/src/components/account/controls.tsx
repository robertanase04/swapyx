"use client";

import { Check } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "cn";
import { actionClass } from "./ui";

/** An on/off switch. Local state only until the API exists. */
export function Toggle({
  label,
  defaultOn = false,
  locked = false,
  hideLabel = false,
}: {
  label: string;
  defaultOn?: boolean;
  locked?: boolean;
  hideLabel?: boolean;
}) {
  const [on, setOn] = useState(defaultOn);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={hideLabel ? label : undefined}
      disabled={locked}
      onClick={() => setOn((value) => !value)}
      className="group inline-flex items-center gap-3 disabled:cursor-not-allowed"
    >
      {!hideLabel && <span className="text-sm">{label}</span>}
      <span
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
          on ? "bg-primary" : "bg-input/60",
          locked && "opacity-60",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 size-5 rounded-full bg-white shadow transition-transform",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

/** A setting with an inline editor that opens in place of its value. */
export function EditableRow({
  label,
  value,
  empty = "Not added",
  hint,
  type = "text",
}: {
  label: string;
  value: string | null;
  empty?: string;
  hint?: string;
  type?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState(value);
  const [draft, setDraft] = useState(value ?? "");
  const inputId = useId();

  return (
    <div className="border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="font-medium">
            {label}
          </label>
          {!editing && (
            <p
              className={cn(
                "mt-0.5 text-sm",
                !current && "text-muted-foreground",
              )}
            >
              {current || empty}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setDraft(current ?? "");
            setEditing((value) => !value);
          }}
          className="shrink-0 text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {editing ? "Cancel" : current ? "Edit" : "Add"}
        </button>
      </div>
      {editing && (
        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault();
            setCurrent(draft.trim() || null);
            setEditing(false);
          }}
        >
          <input
            id={inputId}
            type={type}
            value={draft}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
            className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
          <button type="submit" className={actionClass("primary", "mt-3")}>
            Save
          </button>
        </form>
      )}
    </div>
  );
}

/** A button that turns into a done state after one press. */
export function OneShotButton({
  idle,
  done,
  tone = "outline",
}: {
  idle: string;
  done: string;
  tone?: Parameters<typeof actionClass>[0];
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      disabled={pressed}
      onClick={() => setPressed(true)}
      className={actionClass(
        pressed ? "ghost" : tone,
        pressed ? "text-success disabled:opacity-100" : undefined,
      )}
    >
      {pressed && <Check className="size-4" aria-hidden />}
      {pressed ? done : idle}
    </button>
  );
}
