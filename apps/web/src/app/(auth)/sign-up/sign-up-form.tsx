"use client";

import { authClient } from "@swapyx/auth/client";
import { Check } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { rememberAddress, withNext } from "@/components/auth/confirmation";
import { FormError, PasswordField, TextField } from "@/components/auth/fields";

// Mirrors the limits in packages/auth.
const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

function messageFor(error: { status: number; code?: string }): string {
  if (error.status === 429) {
    return "Too many attempts. Wait a minute, then try again.";
  }
  if (error.code === "INVALID_EMAIL") {
    return "Check the email address: it doesn't look complete.";
  }
  if (error.code === "PASSWORD_TOO_SHORT") {
    return `Use at least ${PASSWORD_MIN} characters for your password.`;
  }
  return "Something went wrong. Try again.";
}

export function SignUpForm({ next }: { next: string | null }) {
  const [password, setPassword] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const longEnough = password.length >= PASSWORD_MIN;

  async function signUp(form: FormData) {
    const name = String(form.get("name")).trim();
    if (!name) return setError("Enter your first name.");
    setSending(true);
    setError(null);
    try {
      const email = String(form.get("email")).trim();
      const result = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL: withNext("/welcome", next),
      });
      if (!result.error) {
        rememberAddress(email);
        window.location.assign(withNext("/verify-email", next));
        return;
      }
      setError(messageFor(result.error));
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
        void signUp(new FormData(event.currentTarget));
      }}
    >
      <TextField
        id="name"
        name="name"
        label="First name"
        hint="Other members see this name."
        autoComplete="given-name"
        maxLength={50}
        autoFocus
        required
      />
      <TextField
        id="email"
        name="email"
        label="Email"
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
          At least {PASSWORD_MIN} characters
        </p>
      </PasswordField>
      {error && <FormError>{error}</FormError>}
      <button
        type="submit"
        disabled={sending}
        className={actionClass("primary", "h-12 w-full text-base")}
      >
        {sending ? "Creating your account…" : "Create account"}
      </button>
    </form>
  );
}
