"use client";

import { useActionFailed } from "@/lib/use-action-failed";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import type { ActionResult } from "@/lib/action-result";
import { actionClass, Pill } from "./ui";

/** An on/off switch that saves as it moves, and moves back if it can't. */
export function Toggle({
  label,
  defaultOn = false,
  locked = false,
  hideLabel = false,
  action,
}: {
  label: string;
  defaultOn?: boolean;
  locked?: boolean;
  hideLabel?: boolean;
  /** Left out for switches that are locked. */
  action?: (on: boolean) => Promise<ActionResult>;
}) {
  const [on, setOn] = useState(defaultOn);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const actionFailed = useActionFailed();

  function flip() {
    if (!action) return;
    const wanted = !on;
    setOn(wanted);
    setError(null);
    start(async () => {
      const result = await action(wanted).catch(actionFailed);
      if (result.ok) return;
      setOn(!wanted);
      setError(result.error);
    });
  }

  const button = (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={hideLabel ? label : undefined}
      disabled={locked || !action || saving}
      onClick={flip}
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
  if (!error) return button;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      {button}
      <span role="alert" className="text-xs text-destructive">
        {error}
      </span>
    </span>
  );
}

/** A setting picked from a list, saved on change. */
export function ChoiceRow({
  label,
  note,
  hint,
  value,
  options,
  action,
}: {
  label: string;
  /** A small mark after the label. */
  note?: string;
  hint?: string;
  value: string;
  options: readonly { value: string; label: string }[];
  action: (value: string) => Promise<ActionResult>;
}) {
  const [current, setCurrent] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const actionFailed = useActionFailed();
  return (
    <label className="block border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <span className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="flex flex-wrap items-center gap-2 font-medium">
            {label}
            {note && <Pill tone="neutral">{note}</Pill>}
          </span>
          {hint && (
            <span className="block text-sm text-muted-foreground">{hint}</span>
          )}
        </span>
        <select
          value={current}
          disabled={saving}
          onChange={(event) => {
            const wanted = event.target.value;
            const before = current;
            setCurrent(wanted);
            setError(null);
            start(async () => {
              const result = await action(wanted).catch(actionFailed);
              if (result.ok) return;
              setCurrent(before);
              setError(result.error);
            });
          }}
          className="h-10 min-w-48 rounded-xl border border-input bg-card px-3 font-medium"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </span>
      {error && (
        <span role="alert" className="mt-1 block text-sm text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}

/** A setting with an inline editor that opens in place of its value. */
export function EditableRow({
  label,
  value,
  display,
  empty,
  hint,
  type = "text",
  multiline = false,
  action,
}: {
  label: string;
  /** What the editor starts with. */
  value: string | null;
  /** What to show when closed, if not the value itself. */
  display?: string | null;
  empty?: string;
  hint?: string;
  type?: string;
  multiline?: boolean;
  action: (value: string) => Promise<ActionResult>;
}) {
  const t = useTranslations("controls");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const actionFailed = useActionFailed();
  const inputId = useId();
  const field = {
    id: inputId,
    name: "value",
    defaultValue: value ?? "",
    autoFocus: true,
    "aria-invalid": error !== null,
    className:
      "w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
  };

  return (
    <div className="border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {editing ? (
            <label htmlFor={inputId} className="font-medium">
              {label}
            </label>
          ) : (
            <>
              <p className="font-medium">{label}</p>
              <p
                className={cn(
                  "mt-0.5 text-sm",
                  !value && "text-muted-foreground",
                )}
              >
                {value ? (display ?? value) : (empty ?? t("notAdded"))}
              </p>
            </>
          )}
        </div>
        <button
          type="button"
          aria-label={t(
            editing ? "cancelField" : value ? "editField" : "addField",
            {
              label,
            },
          )}
          onClick={() => {
            setError(null);
            setEditing((open) => !open);
          }}
          className="shrink-0 text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t(editing ? "cancel" : value ? "edit" : "add")}
        </button>
      </div>
      {editing && (
        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault();
            const wanted = String(
              new FormData(event.currentTarget).get("value"),
            );
            start(async () => {
              const result = await action(wanted).catch(actionFailed);
              if (result.ok) {
                setError(null);
                setEditing(false);
              } else {
                setError(result.error);
              }
            });
          }}
        >
          {multiline ? (
            <textarea
              {...field}
              rows={4}
              className={cn(field.className, "py-2.5")}
            />
          ) : (
            <input
              {...field}
              type={type}
              className={cn(field.className, "h-11")}
            />
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
          <button
            type="submit"
            disabled={saving}
            className={actionClass("primary", "mt-3")}
          >
            {t(saving ? "saving" : "save")}
          </button>
        </form>
      )}
    </div>
  );
}
