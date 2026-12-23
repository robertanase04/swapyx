"use client";

import { authClient } from "@swapyx/auth/client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError, PasswordField, TextField } from "@/components/auth/fields";
import { authProblem } from "@/lib/auth-problem";
import { Expander } from "./expander";
import { actionClass } from "./ui";

/** Where the link in the e-mail ends. */
const CALLBACK = "/account/profile?email=changed";

export function EmailRow({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) {
  const t = useTranslations();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(form: FormData) {
    const newEmail = String(form.get("new-email")).trim();
    if (newEmail.toLowerCase() === email) {
      return setError(t("profile.sameEmail"));
    }
    setBusy(true);
    setError(null);
    try {
      const { error } = await authClient.$fetch("/change-email", {
        method: "POST",
        body: {
          newEmail,
          callbackURL: CALLBACK,
          password: String(form.get("email-password") ?? ""),
        },
      });
      if (error) setError(t(authProblem(error as { code?: string })));
      else setSentTo(newEmail);
    } catch {
      setError(t("errors.connection"));
    }
    setBusy(false);
  }

  return (
    <Expander
      label={t("profile.email")}
      value={<span className="text-foreground">{email}</span>}
      openLabel={t("controls.edit")}
    >
      {() =>
        sentTo ? (
          <p
            role="status"
            className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success"
          >
            {t("profile.emailSent", { email: sentTo })}
          </p>
        ) : (
          <form
            method="post"
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void ask(new FormData(event.currentTarget));
            }}
          >
            <TextField
              id="new-email"
              name="new-email"
              type="email"
              label={t("profile.newEmail")}
              hint={t("profile.newEmailHint")}
              autoComplete="email"
              autoFocus
              required
            />
            {hasPassword && (
              <PasswordField
                id="email-password"
                name="email-password"
                label={t("security.currentPassword")}
                autoComplete="current-password"
                required
              />
            )}
            {error && <FormError>{error}</FormError>}
            <button
              type="submit"
              disabled={busy}
              className={actionClass("primary")}
            >
              {t("profile.sendLink")}
            </button>
          </form>
        )
      }
    </Expander>
  );
}
