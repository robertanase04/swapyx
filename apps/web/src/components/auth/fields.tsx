"use client";

import { Check, Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";

export const inputClass =
  "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function TextField({
  label,
  hint,
  className,
  ...input
}: { label: string; hint?: string } & React.ComponentProps<"input">) {
  return (
    <div>
      <label htmlFor={input.id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        {...input}
        aria-describedby={hint ? `${input.id}-hint` : input["aria-describedby"]}
        className={cn("mt-1.5", inputClass, className)}
      />
      {hint && (
        <p
          id={`${input.id}-hint`}
          className="mt-1.5 text-sm text-muted-foreground"
        >
          {hint}
        </p>
      )}
    </div>
  );
}

export function PasswordField({
  label,
  children,
  ...input
}: { label?: string } & React.ComponentProps<"input">) {
  const t = useTranslations("auth");
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={input.id} className="text-sm font-semibold">
        {label ?? t("password")}
      </label>
      <div className="relative mt-1.5">
        <input
          {...input}
          type={shown ? "text" : "password"}
          className={cn(inputClass, "pr-12")}
        />
        <button
          type="button"
          onClick={() => setShown((value) => !value)}
          aria-label={t(shown ? "hidePassword" : "showPassword")}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {shown ? (
            <EyeOff className="size-5" aria-hidden />
          ) : (
            <Eye className="size-5" aria-hidden />
          )}
        </button>
      </div>
      {children}
    </div>
  );
}

// Mirrors the limits in packages/auth.
export const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

/** For choosing a password: says the rule, and when it is met. */
export function NewPasswordField({
  label,
  autoFocus,
}: {
  label?: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations("signUp");
  const [password, setPassword] = useState("");
  const longEnough = password.length >= PASSWORD_MIN;
  return (
    <PasswordField
      id="password"
      name="password"
      label={label}
      autoComplete="new-password"
      autoFocus={autoFocus}
      minLength={PASSWORD_MIN}
      maxLength={PASSWORD_MAX}
      value={password}
      onChange={(event) => setPassword(event.target.value)}
      aria-describedby="password-rule"
      required
    >
      <p
        id="password-rule"
        className={cn(
          "mt-1.5 flex items-center gap-1.5 text-sm",
          longEnough ? "text-success" : "text-muted-foreground",
        )}
      >
        {longEnough && <Check className="size-4" aria-hidden />}
        {t("passwordRule", { count: PASSWORD_MIN })}
      </p>
    </PasswordField>
  );
}

export function FormError({ id, children }: { id?: string; children: string }) {
  return (
    <p
      id={id}
      role="alert"
      className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      {children}
    </p>
  );
}
