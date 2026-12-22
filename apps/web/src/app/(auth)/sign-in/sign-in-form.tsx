"use client";

import { authClient } from "@swapyx/auth/client";
import { useRef, useState } from "react";
import { actionClass } from "@/components/account/ui";
import {
  rememberAddress,
  sendConfirmation,
  withNext,
} from "@/components/auth/confirmation";
import { FormError, PasswordField, TextField } from "@/components/auth/fields";

function messageFor(error: { status: number; code?: string }): string {
  if (error.code === "ACCOUNT_SUSPENDED") {
    return "This account is suspended. Contact us if you think that's a mistake.";
  }
  if (error.status === 429) {
    return "Too many attempts. Wait a minute, then try again.";
  }
  // The same words for both, so nobody can test which emails have accounts.
  if (error.status === 400 || error.status === 401) {
    return "That email and password don't match.";
  }
  return "Something went wrong. Try again.";
}

export function SignInForm({ next }: { next: string | null }) {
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
        // A full load, so nothing drawn while signed out is reused.
        window.location.assign(next ?? "/explore");
        return;
      }
      // The password was right, but they never confirmed: send a new link.
      if (result.error.code === "EMAIL_NOT_VERIFIED") {
        rememberAddress(email);
        await sendConfirmation(email, next);
        window.location.assign(withNext("/verify-email", next));
        return;
      }
      setError(messageFor(result.error));
      password.current?.select();
    } catch {
      setError("Check your connection and try again.");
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
        label="Email"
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
      />
      {error && <FormError id="sign-in-error">{error}</FormError>}
      <button
        type="submit"
        disabled={sending}
        className={actionClass("primary", "h-12 w-full text-base")}
      >
        {sending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
