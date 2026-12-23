"use client";

import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  passwordRules,
  unmetPasswordRules,
} from "@swapyx/auth/password";
import { Check, Circle, Eye, EyeOff } from "lucide-react";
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

/** A new password, typed twice, with the rules ticked off as they are met. */
export function NewPasswordFields({
  label,
  autoFocus,
}: {
  label?: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations("newPassword");
  const [password, setPassword] = useState("");
  const unmet = unmetPasswordRules(password);
  return (
    <>
      <PasswordField
        id="password"
        name="password"
        label={label}
        autoComplete="new-password"
        autoFocus={autoFocus}
        maxLength={PASSWORD_MAX}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        aria-describedby="password-rules"
        required
      >
        <ul id="password-rules" className="mt-2 space-y-1 text-sm">
          {passwordRules.map((rule) => {
            const met = !unmet.includes(rule);
            const Icon = met ? Check : Circle;
            return (
              <li
                key={rule}
                className={cn(
                  "flex items-center gap-1.5",
                  met ? "text-success" : "text-muted-foreground",
                )}
              >
                <Icon
                  className={cn("size-4 shrink-0", !met && "scale-50")}
                  aria-hidden
                />
                {t(rule, { count: PASSWORD_MIN })}
              </li>
            );
          })}
        </ul>
      </PasswordField>
      <PasswordField
        id="password-again"
        name="password-again"
        label={t("again")}
        autoComplete="new-password"
        maxLength={PASSWORD_MAX}
        required
      />
    </>
  );
}

/** What is wrong with what was typed in NewPasswordFields, if anything. */
export function newPasswordProblem(form: FormData) {
  const password = String(form.get("password"));
  if (unmetPasswordRules(password).length > 0) {
    return "newPassword.weak" as const;
  }
  if (password !== form.get("password-again")) {
    return "newPassword.different" as const;
  }
  return null;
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
