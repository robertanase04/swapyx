"use client";

import { authClient } from "@swapyx/auth/client";
import { Eye, EyeOff } from "lucide-react";
import { useRef, useState } from "react";
import { actionClass } from "@/components/account/ui";

const inputClass =
  "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function messageFor(error: { status: number; code?: string }): string {
  if (error.code === "EMAIL_NOT_VERIFIED") {
    return "Confirm your email first, with the link we sent you when you joined.";
  }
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

export function SignInForm({ next }: { next: string }) {
  const [shown, setShown] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const password = useRef<HTMLInputElement>(null);

  async function signIn(form: FormData) {
    setSending(true);
    setError(null);
    try {
      const result = await authClient.signIn.email({
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      });
      if (!result.error) {
        // A full load, so nothing drawn while signed out is reused.
        window.location.assign(next);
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
      <div>
        <label htmlFor="email" className="text-sm font-semibold">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoFocus
          required
          className={`mt-1.5 ${inputClass}`}
        />
      </div>
      <div>
        <label htmlFor="password" className="text-sm font-semibold">
          Password
        </label>
        <div className="relative mt-1.5">
          <input
            ref={password}
            id="password"
            name="password"
            type={shown ? "text" : "password"}
            autoComplete="current-password"
            required
            aria-invalid={error !== null}
            aria-describedby={error ? "sign-in-error" : undefined}
            className={`pr-12 ${inputClass}`}
          />
          <button
            type="button"
            onClick={() => setShown((value) => !value)}
            aria-label={shown ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {shown ? (
              <EyeOff className="size-5" aria-hidden />
            ) : (
              <Eye className="size-5" aria-hidden />
            )}
          </button>
        </div>
      </div>
      {error && (
        <p
          id="sign-in-error"
          role="alert"
          className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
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
