"use client";

import { authClient } from "@swapyx/auth/client";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { rememberAddress, withNext } from "@/components/auth/confirmation";
import { FormError, PasswordField, TextField } from "@/components/auth/fields";
import { TurnstileError, useTurnstile } from "@/components/auth/turnstile";

// Mirrors the limits in packages/auth.
const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

function problemOf(error: { status: number; code?: string }) {
  if (error.status === 429) {
    return "errors.tooMany" as const;
  }
  if (error.code === "INVALID_EMAIL") {
    return "signUp.badEmail" as const;
  }
  if (error.code === "PASSWORD_TOO_SHORT") {
    return "signUp.passwordTooShort" as const;
  }
  if (error.code === "VERIFICATION_FAILED") {
    return "signUp.checkFailed" as const;
  }
  return "errors.general" as const;
}

export function SignUpForm({
  next,
  turnstileSiteKey,
}: {
  next: string | null;
  turnstileSiteKey: string | null;
}) {
  const t = useTranslations();
  const [password, setPassword] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { check, getToken, reset } = useTurnstile(turnstileSiteKey);
  const longEnough = password.length >= PASSWORD_MIN;

  async function signUp(form: FormData) {
    const name = String(form.get("name")).trim();
    if (!name) return setError(t("signUp.firstNameMissing"));
    setSending(true);
    setError(null);
    try {
      const email = String(form.get("email")).trim();
      const token = await getToken();
      const result = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL: withNext("/welcome", next),
        fetchOptions: token
          ? { headers: { "x-captcha-response": token } }
          : undefined,
      });
      if (!result.error) {
        rememberAddress(email);
        window.location.assign(withNext("/verify-email", next));
        return;
      }
      setError(t(problemOf(result.error), { count: PASSWORD_MIN }));
    } catch (problem) {
      setError(
        problem instanceof TurnstileError
          ? t("signUp.checkBlocked")
          : t("errors.connection"),
      );
    }
    reset();
    setSending(false);
  }

  return (
    <form
      method="post"
      className="mt-8 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void signUp(new FormData(event.currentTarget));
      }}
    >
      <TextField
        id="name"
        name="name"
        label={t("signUp.firstName")}
        hint={t("signUp.firstNameHint")}
        autoComplete="given-name"
        maxLength={50}
        autoFocus
        required
      />
      <TextField
        id="email"
        name="email"
        label={t("auth.email")}
        type="email"
        autoComplete="username"
        required
      />
      <PasswordField
        id="password"
        name="password"
        autoComplete="new-password"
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
          {t("signUp.passwordRule", { count: PASSWORD_MIN })}
        </p>
      </PasswordField>
      {check}
      {error && <FormError>{error}</FormError>}
      <button
        type="submit"
        disabled={sending}
        className={actionClass("primary", "h-12 w-full text-base")}
      >
        {sending ? t("signUp.sending") : t("signUp.submit")}
      </button>
    </form>
  );
}
