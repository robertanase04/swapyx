"use client";

import { authClient } from "@swapyx/auth/client";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { actionClass } from "@/components/account/ui";
import { AuthHeading, authLinkClass } from "@/components/auth/auth-shell";
import { withNext } from "@/components/auth/confirmation";
import { FormError, TextField } from "@/components/auth/fields";
import { authProblem } from "@/lib/auth-problem";

export function SecondStep({ next }: { next: string | null }) {
  const t = useTranslations();
  const [backup, setBackup] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check(form: FormData) {
    setSending(true);
    setError(null);
    const answer = {
      code: String(form.get("code")).replace(/\s/g, ""),
      trustDevice: form.get("trust") === "on",
    };
    try {
      const result = await (backup
        ? authClient.twoFactor.verifyBackupCode(answer)
        : authClient.twoFactor.verifyTotp(answer));
      if (!result.error) {
        // A full load, so nothing drawn while signed out is reused.
        window.location.assign(next ?? "/home");
        return;
      }
      setError(
        t(
          result.error.code === "ACCOUNT_SUSPENDED"
            ? "signIn.suspended"
            : authProblem(result.error),
        ),
      );
    } catch {
      setError(t("errors.connection"));
    }
    setSending(false);
  }

  return (
    <>
      <AuthHeading title={t("twoFactor.title")}>
        {t(backup ? "twoFactor.backupIntro" : "twoFactor.intro")}
      </AuthHeading>
      <form
        method="post"
        className="mt-8 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void check(new FormData(event.currentTarget));
        }}
      >
        <TextField
          // A new field for each kind of code, empty and focused.
          key={backup ? "backup" : "app"}
          id="code"
          name="code"
          label={t(backup ? "twoFactor.backupCode" : "security.appCode")}
          autoComplete={backup ? "off" : "one-time-code"}
          inputMode={backup ? "text" : "numeric"}
          autoFocus
          required
          aria-invalid={error !== null}
          aria-describedby={error ? "code-error" : undefined}
          className="font-mono tracking-widest"
        />
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="trust"
            className="mt-0.5 size-4 accent-primary"
          />
          {t("twoFactor.trust")}
        </label>
        {error && <FormError id="code-error">{error}</FormError>}
        <button
          type="submit"
          disabled={sending}
          className={actionClass("primary", "h-12 w-full text-base")}
        >
          {t(sending ? "signIn.sending" : "signIn.submit")}
        </button>
      </form>
      <div className="mt-8 space-y-2 text-sm">
        <p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setBackup((value) => !value);
            }}
            className={authLinkClass}
          >
            {t(backup ? "twoFactor.useApp" : "twoFactor.useBackup")}
          </button>
        </p>
        <p>
          <Link href={withNext("/sign-in", next)} className={authLinkClass}>
            {t("twoFactor.startOver")}
          </Link>
        </p>
      </div>
    </>
  );
}
