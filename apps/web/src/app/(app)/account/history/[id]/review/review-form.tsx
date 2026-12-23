"use client";

import { Check, EyeOff, Lock, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { useActionFailed } from "@/lib/use-action-failed";
import { sendReview } from "@/modules/swaps";

// Mirrors the limits in @swapyx/core (reviews.ts).
const BODY_MIN = 30;
const BODY_MAX = 2000;
const NOTE_MAX = 1000;

const starWords = ["star1", "star2", "star3", "star4", "star5"] as const;

// Also the keys of their texts: "care" and "careHint".
const homeAspects = ["accuracy", "cleanliness", "workspace"] as const;
const guestAspects = ["care", "houseRules"] as const;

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
  const t = useTranslations("review");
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
          <span className="sr-only">{t("starCount", { count: n })}</span>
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
  other: {
    name: string;
    photo: string | null;
    initials: string;
    tone: string;
  };
  rates: { home: boolean; guest: boolean };
  closesOn: string;
  theirsWritten: boolean;
  alreadySent: boolean;
}) {
  const t = useTranslations("review");
  const actionFailed = useActionFailed();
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
    "communication" as const,
  ];
  const length = body.trim().length;
  const missing =
    rating === 0
      ? t("chooseStars")
      : length < BODY_MIN
        ? t("tooShort", { min: BODY_MIN, left: BODY_MIN - length })
        : null;

  if (alreadySent) {
    return (
      <div className="rounded-2xl bg-card p-6 text-center shadow-card sm:p-10">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
          <Check className="size-7" aria-hidden />
        </span>
        <h2 className="mt-4 font-display text-2xl font-semibold">
          {t(theirsWritten ? "bothPublic" : "sent")}
        </h2>
        <p className="mx-auto mt-2 max-w-[46ch] text-muted-foreground">
          {theirsWritten
            ? t("bothPublicBody", { name: other.name })
            : t("sentBody", { name: other.name, date: closesOn })}
        </p>
        <Link
          href="/account/history"
          className={actionClass("outline", "mt-6")}
        >
          {t("back")}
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
          <p className="font-semibold">{t("togetherTitle")}</p>
          <p className="mt-0.5 text-ink/80">
            {theirsWritten
              ? t("togetherWritten", { name: other.name })
              : t("togetherOpen", { name: other.name, date: closesOn })}
          </p>
        </div>
      </div>

      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <h2 className="font-display text-xl font-semibold">{t("overall")}</h2>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Stars
            value={rating}
            onChange={setRating}
            label={t("overallRating")}
            size="lg"
          />
          <span
            aria-live="polite"
            className={cn(
              "text-sm font-medium",
              rating ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {rating ? t(starWords[rating - 1]!) : t("tapStar")}
          </span>
        </div>
        {showErrors && rating === 0 && (
          <p className="mt-2 text-sm text-destructive">{t("chooseStars")}</p>
        )}

        <h3 className="mt-7 text-sm font-semibold text-muted-foreground">
          {t.rich("details", {
            note: (words) => <span className="font-normal">{words}</span>,
          })}
        </h3>
        <ul className="mt-2 divide-y">
          {list.map((aspect) => (
            <li
              key={aspect}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"
            >
              <div>
                <p className="font-medium">{t(aspect)}</p>
                <p className="text-xs text-muted-foreground">
                  {t(`${aspect}Hint`)}
                </p>
              </div>
              <Stars
                value={aspects[aspect] ?? 0}
                onChange={(v) => setAspects((a) => ({ ...a, [aspect]: v }))}
                label={t(aspect)}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <label htmlFor={bodyId} className="font-display text-xl font-semibold">
          {t("yourReview")}
        </label>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(rates.home ? "publicHome" : "publicProfile", { name: other.name })}
        </p>
        <textarea
          id={bodyId}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={BODY_MAX}
          rows={6}
          aria-invalid={showErrors && length < BODY_MIN}
          aria-describedby={`${bodyId}-count`}
          placeholder={t(rates.home ? "homeExample" : "guestExample")}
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
            {length < BODY_MIN ? t("atLeast", { min: BODY_MIN }) : t("removed")}
          </span>
          <span>
            {body.length} / {BODY_MAX}
          </span>
        </p>
      </section>

      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <label htmlFor={noteId} className="flex items-center gap-2">
          <Avatar
            photo={other.photo}
            initials={other.initials}
            tone={other.tone}
            className="size-8 text-xs"
          />
          <span className="font-display text-xl font-semibold">
            {t("note", { name: other.name })}
          </span>
        </label>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <EyeOff className="size-4" aria-hidden />{" "}
          {t("noteHint", { name: other.name })}
        </p>
        <textarea
          id={noteId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          rows={3}
          placeholder={t("noteExample")}
          className="mt-3 w-full resize-y rounded-xl border border-input bg-transparent px-3.5 py-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("noEdit")}</p>
        <div className="flex flex-col items-end gap-1">
          <button
            type="submit"
            disabled={sending}
            className={actionClass("primary", "px-6 py-2.5 text-base")}
          >
            {t(sending ? "sending" : "send")}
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
