"use client";

import { actionFailed } from "@/lib/action-failed";
import { Check, EyeOff, Lock, Star } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { sendReview } from "@/modules/swaps";

// Mirrors the limits in @swapyx/core (reviews.ts).
const BODY_MIN = 30;
const BODY_MAX = 2000;
const NOTE_MAX = 1000;

const starWords = [
  "",
  "Poor",
  "Below what was promised",
  "Fine",
  "Good",
  "Wonderful",
];

type Aspect = { id: string; label: string; hint: string };

const homeAspects: Aspect[] = [
  {
    id: "accuracy",
    label: "Matched the listing",
    hint: "Photos, rooms, what was included",
  },
  {
    id: "cleanliness",
    label: "Clean on arrival",
    hint: "Kitchen, bathroom, bedding",
  },
  {
    id: "workspace",
    label: "Workspace and Wi-Fi",
    hint: "Desk, chair, light, the speed promised",
  },
];
const guestAspects: Aspect[] = [
  {
    id: "care",
    label: "Cared for your home",
    hint: "Left it the way they found it",
  },
  {
    id: "houseRules",
    label: "Kept the house rules",
    hint: "Guests, noise, pets, smoking",
  },
];
const communication: Aspect = {
  id: "communication",
  label: "Communication",
  hint: "Quick, clear and friendly",
};

/** Five radio buttons that look like stars: arrow keys work out of the box. */
function Stars({
  value,
  onChange,
  label,
  size = "sm",
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  size?: "sm" | "lg";
}) {
  const name = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex items-center"
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <label
          key={n}
          onMouseEnter={() => setHover(n)}
          className={cn(
            "cursor-pointer rounded-md has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
            size === "lg" ? "p-1" : "p-0.5",
          )}
        >
          <input
            type="radio"
            name={name}
            value={n}
            checked={value === n}
            onChange={() => onChange(n)}
            className="sr-only"
          />
          <span className="sr-only">
            {n} {n === 1 ? "star" : "stars"}
          </span>
          <Star
            aria-hidden
            className={cn(
              "transition",
              size === "lg" ? "size-9 sm:size-10" : "size-5",
              n <= shown
                ? "fill-accent text-accent"
                : "fill-transparent text-border",
              hover > 0 && n <= hover && "scale-110",
            )}
          />
        </label>
      ))}
    </div>
  );
}

export function ReviewForm({
  exchangeId,
  other,
  rates,
  closesOn,
  theirsWritten,
  alreadySent,
}: {
  exchangeId: string;
  other: { name: string; initials: string; tone: string };
  rates: { home: boolean; guest: boolean };
  closesOn: string;
  theirsWritten: boolean;
  alreadySent: boolean;
}) {
  const [rating, setRating] = useState(0);
  const [aspects, setAspects] = useState<Record<string, number>>({});
  const [body, setBody] = useState("");
  const [note, setNote] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, start] = useTransition();
  const bodyId = useId();
  const noteId = useId();

  const list = [
    ...(rates.home ? homeAspects : []),
    ...(rates.guest ? guestAspects : []),
    communication,
  ];
  const length = body.trim().length;
  const missing =
    rating === 0
      ? "Choose a star rating."
      : length < BODY_MIN
        ? `Write at least ${BODY_MIN} characters (${BODY_MIN - length} to go).`
        : null;

  if (alreadySent) {
    return (
      <div className="rounded-2xl bg-card p-6 text-center shadow-card sm:p-10">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
          <Check className="size-7" aria-hidden />
        </span>
        <h2 className="mt-4 font-display text-2xl font-semibold">
          {theirsWritten ? "Both reviews are now public" : "Review sent"}
        </h2>
        <p className="mx-auto mt-2 max-w-[46ch] text-muted-foreground">
          {theirsWritten
            ? `You and ${other.name} can now each see what the other wrote.`
            : `It stays private until ${other.name} writes one too, or until ${closesOn}. Then both appear at once.`}
        </p>
        <Link
          href="/account/history"
          className={actionClass("outline", "mt-6")}
        >
          Back to history
        </Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (missing) {
          setShowErrors(true);
          return;
        }
        setFailure(null);
        // Once it's saved the page redraws with alreadySent.
        start(async () => {
          const result = await sendReview({
            exchangeId,
            rating,
            ratings: aspects,
            body,
            privateNote: note,
          }).catch(actionFailed);
          if (!result.ok) {
            setFailure(result.error);
          }
        });
      }}
      className="space-y-6"
    >
      <div className="flex gap-3 rounded-2xl bg-primary-soft p-4 text-sm sm:p-5">
        <Lock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-semibold">Reviews are revealed together</p>
          <p className="mt-0.5 text-ink/80">
            {theirsWritten
              ? `${other.name} has already reviewed you. You'll both see each other's review the moment you send yours.`
              : `${other.name} won't see yours until they write theirs, or until ${closesOn}. So you can be honest.`}
          </p>
        </div>
      </div>

      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <h2 className="font-display text-xl font-semibold">Overall</h2>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Stars
            value={rating}
            onChange={setRating}
            label="Overall rating"
            size="lg"
          />
          <span
            aria-live="polite"
            className={cn(
              "text-sm font-medium",
              rating ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {rating ? starWords[rating] : "Tap a star"}
          </span>
        </div>
        {showErrors && rating === 0 && (
          <p className="mt-2 text-sm text-destructive">Choose a star rating.</p>
        )}

        <h3 className="mt-7 text-sm font-semibold text-muted-foreground">
          The details <span className="font-normal">(optional)</span>
        </h3>
        <ul className="mt-2 divide-y">
          {list.map((aspect) => (
            <li
              key={aspect.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"
            >
              <div>
                <p className="font-medium">{aspect.label}</p>
                <p className="text-xs text-muted-foreground">{aspect.hint}</p>
              </div>
              <Stars
                value={aspects[aspect.id] ?? 0}
                onChange={(v) => setAspects((a) => ({ ...a, [aspect.id]: v }))}
                label={aspect.label}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <label htmlFor={bodyId} className="font-display text-xl font-semibold">
          Your review
        </label>
        <p className="mt-1 text-sm text-muted-foreground">
          Public, on {other.name}&apos;s profile
          {rates.home ? " and home" : ""}. What would help the next person
          decide?
        </p>
        <textarea
          id={bodyId}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={BODY_MAX}
          rows={6}
          aria-invalid={showErrors && length < BODY_MIN}
          aria-describedby={`${bodyId}-count`}
          placeholder={
            rates.home
              ? "The desk by the window, the café downstairs, how the Wi-Fi held up on calls…"
              : "How they looked after your home, how easy they were to reach…"
          }
          className="mt-3 w-full resize-y rounded-xl border border-input bg-transparent px-3.5 py-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
        />
        <p
          id={`${bodyId}-count`}
          className={cn(
            "mt-1.5 flex justify-between text-xs tabular-nums",
            showErrors && length < BODY_MIN
              ? "text-destructive"
              : "text-muted-foreground",
          )}
        >
          <span>
            {length < BODY_MIN
              ? `At least ${BODY_MIN} characters`
              : "Phone numbers and links are removed"}
          </span>
          <span>
            {body.length} / {BODY_MAX}
          </span>
        </p>
      </section>

      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <label htmlFor={noteId} className="flex items-center gap-2">
          <Avatar
            initials={other.initials}
            tone={other.tone}
            className="size-8 text-xs"
          />
          <span className="font-display text-xl font-semibold">
            A private note to {other.name}
          </span>
        </label>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <EyeOff className="size-4" aria-hidden /> Optional. Only {other.name}{" "}
          sees it, when the reviews are revealed.
        </p>
        <textarea
          id={noteId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          rows={3}
          placeholder="Thanks for the plants tip! The bathroom tap drips a little."
          className="mt-3 w-full resize-y rounded-xl border border-input bg-transparent px-3.5 py-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          You can&apos;t edit a review once it&apos;s sent.
        </p>
        <div className="flex flex-col items-end gap-1">
          <button
            type="submit"
            disabled={sending}
            className={actionClass("primary", "px-6 py-2.5 text-base")}
          >
            {sending ? "Sending…" : "Send review"}
          </button>
          {(failure || (showErrors && missing)) && (
            <p role="alert" className="text-sm text-destructive">
              {failure ?? missing}
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
