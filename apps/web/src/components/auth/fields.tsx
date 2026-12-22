"use client";

import { Eye, EyeOff } from "lucide-react";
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
  children,
  ...input
}: React.ComponentProps<"input">) {
  const t = useTranslations("auth");
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={input.id} className="text-sm font-semibold">
        {t("password")}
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
