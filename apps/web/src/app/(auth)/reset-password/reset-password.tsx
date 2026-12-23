"use client";

import { authClient } from "@swapyx/auth/client";
import { MailWarning } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { actionClass } from "@/components/account/ui";
import { AuthHeading } from "@/components/auth/auth-shell";
import {
  FormError,
  NewPasswordFields,
  newPasswordProblem,
} from "@/components/auth/fields";

function problemOf(error: { status: number; code?: string }) {
  if (error.status === 429) {
    return "errors.tooMany" as const;
  }
  if (error.code === "PASSWORD_TOO_WEAK") {
    return "newPassword.weak" as const;
  }
  return "errors.general" as const;
}

function DeadLink() {
  const t = useTranslations("resetPassword");
  return (
    <div role="status">
      <span className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-warning-soft text-warning">
        <MailWarning className="size-7" aria-hidden />
      </span>
      <AuthHeading title={t("failedTitle")}>{t("failedBody")}</AuthHeading>
      <Link
        href="/forgot-password"
        className={actionClass("primary", "mt-8 h-12 w-full text-base")}
      >
        {t("sendNew")}
      </Link>
    </div>
  );
}

/** `token` is null when the link was used, is too old or was cut short. */
export function ResetPassword({ token }: { token: string | null }) {
  const t = useTranslations();
  const [dead, setDead] = useState(token === null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (dead || token === null) return <DeadLink />;

  async function save(token: string, form: FormData) {
    const problem = newPasswordProblem(form);
    if (problem) return setError(t(problem));
    setSaving(true);
    setError(null);
    try {
      const result = await authClient.resetPassword({
        token,
        newPassword: String(form.get("password")),
      });
      if (!result.error) {
        // A full load, and one that "back" doesn't undo: the link is spent.
        window.location.replace("/sign-in?password=changed");
        return;
      }
      if (result.error.code === "INVALID_TOKEN") return setDead(true);
      setError(t(problemOf(result.error)));
    } catch {
      setError(t("errors.connection"));
    }
    setSaving(false);
  }

  return (
    <>
      <AuthHeading title={t("resetPassword.chooseTitle")}>
        {t("resetPassword.chooseIntro")}
      </AuthHeading>
      <form
        method="post"
        className="mt-8 space-y-5"
        onChange={() => setError(null)}
        onSubmit={(event) => {
          event.preventDefault();
          void save(token, new FormData(event.currentTarget));
        }}
      >
        <NewPasswordFields label={t("resetPassword.newPassword")} autoFocus />
        {error && <FormError>{error}</FormError>}
        <button
          type="submit"
          disabled={saving}
          className={actionClass("primary", "h-12 w-full text-base")}
        >
          {t(saving ? "resetPassword.saving" : "resetPassword.save")}
        </button>
      </form>
    </>
  );
}
