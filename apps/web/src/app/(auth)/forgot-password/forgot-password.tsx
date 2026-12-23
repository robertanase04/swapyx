"use client";

import { authClient } from "@swapyx/auth/client";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { actionClass } from "@/components/account/ui";
import { AuthHeading, authLinkClass } from "@/components/auth/auth-shell";
import { FormError, TextField } from "@/components/auth/fields";
import { TurnstileError, useTurnstile } from "@/components/auth/turnstile";

function problemOf(error: { status: number; code?: string }) {
  if (error.status === 429) {
    return "errors.tooMany" as const;
  }
  if (error.code === "VERIFICATION_FAILED") {
    return "signUp.checkFailed" as const;
  }
  if (error.status === 400) {
    return "signUp.badEmail" as const;
  }
  return "errors.general" as const;
}

function AskForLink({
  address,
  onSent,
  turnstileSiteKey,
}: {
  address: string;
  onSent: (address: string) => void;
  turnstileSiteKey: string | null;
}) {
  const t = useTranslations();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { check, getToken, reset } = useTurnstile(turnstileSiteKey);

  async function send(email: string) {
    setSending(true);
    setError(null);
    try {
      const token = await getToken();
      const result = await authClient.requestPasswordReset({
        email,
        fetchOptions: token
          ? { headers: { "x-captcha-response": token } }
          : undefined,
      });
      if (!result.error) return onSent(email);
      setError(t(problemOf(result.error)));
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
    <>
      <AuthHeading title={t("resetPassword.title")}>
        {t("resetPassword.intro")}
      </AuthHeading>
      <form
        method="post"
        className="mt-8 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void send(String(form.get("email")).trim());
        }}
      >
        <TextField
          id="email"
          name="email"
          label={t("auth.email")}
          type="email"
          autoComplete="username"
          defaultValue={address}
          autoFocus
          required
        />
        {check}
        {error && <FormError>{error}</FormError>}
        <button
          type="submit"
          disabled={sending}
          className={actionClass("primary", "h-12 w-full text-base")}
        >
          {t(sending ? "resetPassword.sending" : "resetPassword.submit")}
        </button>
      </form>
    </>
  );
}

/** Says the same whether or not the address has an account. */
function LinkSent({
  address,
  onAgain,
}: {
  address: string;
  onAgain: () => void;
}) {
  const t = useTranslations("resetPassword");
  return (
    <div role="status">
      <span className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        <MailCheck className="size-7" aria-hidden />
      </span>
      <AuthHeading title={t("sentTitle")}>
        {t.rich("sentBody", {
          address: () => (
            <strong className="font-semibold break-words text-foreground">
              {address}
            </strong>
          ),
        })}
      </AuthHeading>
      <p className="mt-4 text-sm text-muted-foreground">
        {t.rich("nothingYet", {
          again: (text) => (
            <button type="button" onClick={onAgain} className={authLinkClass}>
              {text}
            </button>
          ),
        })}
      </p>
    </div>
  );
}

export function ForgotPassword({
  turnstileSiteKey,
}: {
  turnstileSiteKey: string | null;
}) {
  const t = useTranslations("resetPassword");
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);

  return (
    <>
      {sent ? (
        <LinkSent address={address} onAgain={() => setSent(false)} />
      ) : (
        <AskForLink
          address={address}
          onSent={(email) => {
            setAddress(email);
            setSent(true);
          }}
          turnstileSiteKey={turnstileSiteKey}
        />
      )}
      <p className="mt-8 text-sm">
        <Link href="/sign-in" className={authLinkClass}>
          {t("backToSignIn")}
        </Link>
      </p>
    </>
  );
}
