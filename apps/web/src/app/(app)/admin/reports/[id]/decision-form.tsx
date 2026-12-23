"use client";

import type { ReportMeasure } from "@swapyx/validation";
import { type SubmitEvent, useState, useTransition } from "react";
import { actionClass, Panel } from "@/components/account/ui";
import { actionFailed } from "@/lib/action-failed";
import { decide } from "@/modules/reports";

type Choice = ReportMeasure | "none";

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const fieldClass =
  "mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function DecisionForm({
  reportId,
  ground,
  hasHome,
  member,
}: {
  reportId: string;
  /** The rule that usually fits this kind of report. */
  ground: string;
  hasHome: boolean;
  /** Null when we can't tell who the report is about. */
  member: { name: string; openRequests: number; comingStays: number } | null;
}) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const choices: {
    value: Choice;
    label: string;
    effect: string;
    button: string;
  }[] = [
    {
      value: "none",
      label: "No action",
      effect: "Nothing breaks our rules or the law.",
      button: "Close without action",
    },
  ];
  if (member) {
    choices.push({
      value: "warning",
      label: "Warn them",
      effect: "Nothing changes on their account.",
      button: `Warn ${member.name}`,
    });
    if (hasHome) {
      choices.push({
        value: "home_hidden",
        label: "Hide the home",
        effect:
          "Nobody finds it, and the owner can't make it public. Requests and agreed stays there go on.",
        button: "Hide the home",
      });
    }
    choices.push({
      value: "account_suspended",
      label: "Suspend the account",
      effect: `They are signed out, their homes are hidden and a membership stops renewing. ${
        member.openRequests + member.comingStays > 0
          ? `This cancels ${plural(member.openRequests, "open request")} and ${plural(member.comingStays, "coming stay")}, and that can't be undone.`
          : "They have no open requests or coming stays."
      }`,
      button: `Suspend ${member.name}`,
    });
  }
  const chosen = choices.find((option) => option.value === choice);
  const acts = choice !== null && choice !== "none";

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (choice === null) {
      setError("Choose what to do about it.");
      return;
    }
    const data = new FormData(event.currentTarget);
    start(async () => {
      const result = await decide({
        reportId,
        measure: choice === "none" ? null : choice,
        decision: String(data.get("decision") ?? ""),
        ground: String(data.get("ground") ?? ""),
      }).catch(actionFailed);
      setError(result.ok ? null : result.error);
    });
  }

  return (
    <Panel title="Your decision">
      <form onSubmit={onSubmit} className="space-y-5">
        {!member && (
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm">
            The link doesn&apos;t lead to a home or a conversation we know, so
            there is nobody to act on. Write to the reporter if you need a
            better link.
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="sr-only">What to do</legend>
          {choices.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm has-checked:border-primary has-checked:bg-primary-soft"
            >
              <input
                type="radio"
                name="measure"
                value={option.value}
                checked={choice === option.value}
                onChange={() => {
                  setChoice(option.value);
                  setError(null);
                }}
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span>
                <span className="font-semibold">{option.label}</span>
                <span className="block text-muted-foreground">
                  {option.effect}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="decision" className="text-sm font-medium">
            {acts
              ? `Your reasons, sent to ${member?.name}`
              : "Your reasons, sent to the reporter"}
          </label>
          <textarea
            id="decision"
            name="decision"
            rows={5}
            aria-describedby="decision-hint"
            className={fieldClass}
          />
          <p id="decision-hint" className="mt-1 text-sm text-muted-foreground">
            {acts
              ? "Say what happened and when. Don't say who reported it, or anything that gives them away. The reporter only hears that we acted."
              : "Say what you checked and why it's fine. The reported member hears nothing."}
          </p>
        </div>
        {/* Stays in the form, so that switching keeps what was typed. */}
        <div hidden={!acts}>
          <label htmlFor="ground" className="text-sm font-medium">
            Rule or law they broke
          </label>
          <input
            id="ground"
            name="ground"
            defaultValue={ground}
            className={fieldClass}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className={actionClass(
            choice === "account_suspended" ? "danger" : "primary",
            "h-11 w-full",
          )}
        >
          {pending ? "Saving…" : (chosen?.button ?? "Decide")}
        </button>
      </form>
    </Panel>
  );
}
