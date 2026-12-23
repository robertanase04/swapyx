"use client";

import { authClient } from "@swapyx/auth/client";
import { KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRef, useState } from "react";
import { actionClass } from "@/components/account/ui";
import {
  confirmAgain,
  rememberAddress,
  sendConfirmation,
  withNext,
} from "@/components/auth/confirmation";
import { authLinkClass } from "@/components/auth/auth-shell";
import { FormError, PasswordField, TextField } from "@/components/auth/fields";

function problemOf(error: { status: number; code?: string }) {
  if (error.code === "ACCOUNT_SUSPENDED") {
    return "signIn.suspended" as const;
  }
  if (error.status === 429) {
    return "errors.tooMany" as const;
  }
  // The same words for both, so nobody can test which emails have accounts.
  if (error.status === 400 || error.status === 401) {
    return "signIn.wrong" as const;
  }
  return "errors.general" as const;
}

export function SignInForm({ next }: { next: string | null }) {
  const t = useTranslations();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const password = useRef<HTMLInputElement>(null);

  async function signIn(form: FormData) {
    setSending(true);
    setError(null);
    try {
      const email = String(form.get("email")).trim();
      const result = await authClient.signIn.email({
        email,
        password: String(form.get("password")),
      });
      if (!result.error) {
        if ("twoFactorRedirect" in result.data) {
          window.location.assign(withNext("/sign-in/two-factor", next));
          return;
        }
        // A full load, so nothing drawn while signed out is reused.
        window.location.assign(next ?? "/home");
        return;
      }
      // The password was right, but they never confirmed: send a new link.
      if (result.error.code === "EMAIL_NOT_VERIFIED") {
        rememberAddress(email);
        await sendConfirmation(email, next);
        window.location.assign(confirmAgain("unconfirmed", next));
        return;
      }
      setError(t(problemOf(result.error)));
      password.current?.select();
    } catch {
      setError(t("errors.connection"));
    }
    setSending(false);
  }

  async function signInWithPasskey() {
    setSending(true);
    setError(null);
    try {
      const result = await authClient.signIn.passkey();
      if (!result.error) {
        window.location.assign(next ?? "/home");
        return;
      }
      const code = "code" in result.error ? result.error.code : undefined;
      // Closing the browser's window is an answer, not a problem.
      if (code !== "AUTH_CANCELLED" && code !== "ERROR_CEREMONY_ABORTED") {
        setError(
          t(
            code === "ACCOUNT_SUSPENDED"
              ? "signIn.suspended"
              : result.error.status === 429
                ? "errors.tooMany"
                : "signIn.passkeyFailed",
          ),
        );
      }
    } catch {
      setError(t("errors.connection"));
    }
    setSending(false);
  }

  return (
    <form
      method="post"
      className="mt-8 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void signIn(new FormData(event.currentTarget));
      }}
    >
      <TextField
        id="email"
        name="email"
        label={t("auth.email")}
        type="email"
        autoComplete="username"
        autoFocus
        required
      />
      <PasswordField
        ref={password}
        id="password"
        name="password"
        autoComplete="current-password"
        required
        aria-invalid={error !== null}
        aria-describedby={error ? "sign-in-error" : undefined}
      >
        <p className="mt-2 text-sm">
          <Link href="/forgot-password" className={authLinkClass}>
            {t("signIn.forgot")}
          </Link>
        </p>
      </PasswordField>
      {error && <FormError id="sign-in-error">{error}</FormError>}
      <button
        type="submit"
        disabled={sending}
        className={actionClass("primary", "h-12 w-full text-base")}
      >
        {sending ? t("signIn.sending") : t("signIn.submit")}
      </button>
      <button
        type="button"
        disabled={sending}
        onClick={signInWithPasskey}
        className={actionClass("outline", "h-12 w-full text-base")}
      >
        <KeyRound className="size-4" aria-hidden />
        {t("signIn.withPasskey")}
      </button>
    </form>
  );
}
