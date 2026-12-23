"use client";

import { CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { z } from "zod";
import { actionClass } from "@/components/account/ui";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionFailed } from "@/lib/use-action-failed";
import {
  withdraw,
  withdrawalSchema,
  type Withdrawal,
} from "@/modules/withdrawals";

export type Purchase = {
  id: string;
  title: string;
  bought: string;
  until: string;
  /** A membership, which could also just stop renewing. */
  isPlan: boolean;
  /** What withdrawing does, in sentences. */
  effects: string[];
};

const OTHER = "other";

type ErrorKey =
  "pickOne" | "detailsNeeded" | "noLinks" | "nameNeeded" | "emailNeeded";
type Errors = Partial<Record<"purchase" | keyof Withdrawal, ErrorKey>>;

/**
 * The two steps the law asks for: the statement, then a button that only
 * confirms the withdrawal.
 */
export function WithdrawForm({
  signedIn,
  purchases,
  name: knownName,
  email: knownEmail,
}: {
  signedIn: boolean;
  purchases: Purchase[];
  name: string;
  email: string;
}) {
  const t = useTranslations("withdraw");
  const locale = useLocale();
  const actionFailed = useActionFailed();
  const [choice, setChoice] = useState<string | null>(
    purchases.length === 0
      ? OTHER
      : purchases.length === 1
        ? purchases[0]!.id
        : null,
  );
  const [name, setName] = useState(knownName);
  const [email, setEmail] = useState(knownEmail);
  const [details, setDetails] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<"write" | "confirm">("write");
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // A new step replaces what had the focus: move it to the step's heading.
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = sentAt ? "done" : step;
  const before = useRef(shown);
  useEffect(() => {
    if (before.current !== shown) heading.current?.focus();
    before.current = shown;
  }, [shown]);

  const purchase = purchases.find(({ id }) => id === choice);
  const input: Withdrawal = {
    name,
    email,
    checkoutId: purchase?.id ?? null,
    details: purchase ? "" : details,
  };

  function review(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (choice === null) {
      setErrors({ purchase: "pickOne" });
      return;
    }
    const parsed = withdrawalSchema.safeParse(input);
    if (!parsed.success) {
      const fields = z.flattenError(parsed.error).fieldErrors;
      setErrors(
        Object.fromEntries(
          Object.entries(fields).map(([field, messages]) => [
            field,
            messages[0],
          ]),
        ) as Errors,
      );
      return;
    }
    setErrors({});
    setFailure(null);
    setStep("confirm");
  }

  function confirm() {
    start(async () => {
      const result = await withdraw(input).catch(actionFailed);
      if (result.ok) setSentAt(result.submittedAt);
      else setFailure(result.error);
    });
  }

  if (sentAt) {
    return (
      <div role="status" className="rounded-2xl bg-success-soft p-6">
        <h2
          ref={heading}
          tabIndex={-1}
          className="flex items-center gap-2 font-display text-lg font-semibold text-success outline-none"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden /> {t("done")}
        </h2>
        <p className="mt-2">
          {t("doneBody", {
            time: new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, {
              dateStyle: "long",
              timeStyle: "short",
            }).format(new Date(sentAt)),
            email: email.trim(),
          })}
        </p>
      </div>
    );
  }

  if (step === "confirm") {
    return (
      <section className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <h2
          ref={heading}
          tabIndex={-1}
          className="font-display text-xl font-semibold outline-none"
        >
          {t("review")}
        </h2>
        <blockquote className="mt-4 rounded-xl bg-secondary px-4 py-3 font-medium break-words">
          {t("statement", {
            name: name.trim(),
            contract: purchase
              ? `${purchase.title}. ${purchase.bought}`
              : details.trim(),
          })}
        </blockquote>
        <ul className="mt-4 list-disc space-y-1.5 pl-5">
          {(purchase?.effects ?? [t("effectOther")]).map((effect) => (
            <li key={effect}>{effect}</li>
          ))}
          <li className="break-words">
            {t("confirmTo", { email: email.trim() })}
          </li>
        </ul>
        {failure && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {failure}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={pending}
            onClick={confirm}
            className={actionClass("primary", "h-11 px-5")}
          >
            {pending ? t("sending") : t("confirm")}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setStep("write")}
            className={actionClass("outline", "h-11 px-5")}
          >
            {t("back")}
          </button>
        </div>
      </section>
    );
  }

  const error = (field: keyof Errors) =>
    errors[field] && (
      <FieldError id={`${field}-error`}>{t(errors[field])}</FieldError>
    );
  const invalid = (field: keyof Errors) => ({
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
  });

  return (
    <form onSubmit={review} noValidate className="space-y-6">
      {purchases.length > 0 ? (
        <fieldset>
          <legend
            ref={heading as React.Ref<HTMLLegendElement & HTMLHeadingElement>}
            tabIndex={-1}
            className="mb-3 font-medium outline-none"
          >
            {t("which")}
          </legend>
          <div className="space-y-2">
            {[...purchases, null].map((option) => (
              <label
                key={option?.id ?? OTHER}
                className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card px-4 py-3 has-checked:border-primary has-checked:bg-primary-soft"
              >
                <input
                  type="radio"
                  name="purchase"
                  checked={choice === (option?.id ?? OTHER)}
                  onChange={() => {
                    setChoice(option?.id ?? OTHER);
                    setErrors({});
                  }}
                  className="mt-1 accent-[var(--primary)]"
                />
                <span>
                  <span className="font-semibold">
                    {option?.title ?? t("other")}
                  </span>
                  {option && (
                    <span className="block text-sm text-muted-foreground">
                      {option.bought} · {option.until}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
          {error("purchase")}
        </fieldset>
      ) : (
        signedIn && <p className="text-sm">{t("nothing")}</p>
      )}

      {choice === OTHER && (
        <Field>
          <FieldLabel htmlFor="details">{t("details")}</FieldLabel>
          <textarea
            id="details"
            value={details}
            maxLength={500}
            onChange={(event) => setDetails(event.target.value)}
            className="min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
            {...invalid("details")}
          />
          <FieldDescription>{t("detailsHint")}</FieldDescription>
          {error("details")}
        </Field>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="name">{t("name")}</FieldLabel>
          <Input
            id="name"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            {...invalid("name")}
          />
          {error("name")}
        </Field>
        <Field>
          <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            {...invalid("email")}
          />
          {error("email")}
        </Field>
      </div>

      <button type="submit" className={actionClass("primary", "h-11 px-6")}>
        {t("continue")}
      </button>
    </form>
  );
}
