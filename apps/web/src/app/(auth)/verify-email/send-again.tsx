"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { actionClass } from "@/components/account/ui";
import {
  rememberAddress,
  rememberedAddress,
  sendConfirmation,
  withNext,
} from "@/components/auth/confirmation";
import { FormError, TextField } from "@/components/auth/fields";

const WAIT_SECONDS = 30;
const never = () => () => {};

function useAddress() {
  return useSyncExternalStore(never, rememberedAddress, () => null);
}

export function ConfirmationAddress() {
  const t = useTranslations("verifyEmail");
  const address = useAddress();
  return address ? (
    <strong className="font-semibold break-words text-foreground">
      {address}
    </strong>
  ) : (
    t("yourAddress")
  );
}

export function SendAgain({
  next,
  failed,
  simulated,
}: {
  next: string | null;
  failed: boolean;
  simulated: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const known = useAddress();
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Signed in from another tab? Coming back here moves this one on too.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [router]);

  async function send(email: string) {
    setSending(true);
    setSent(false);
    setError(null);
    try {
      const result = await sendConfirmation(email, next);
      if (!result.error) {
        rememberAddress(email);
        setSent(true);
        setWait(WAIT_SECONDS);
        // Drops ?problem=, and shows the new e-mail on the test version.
        router.replace(withNext("/verify-email", next));
        router.refresh();
      } else {
        setError(
          result.error.status === 429
            ? t("errors.tooMany")
            : t("verifyEmail.sendFailed"),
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
      className={failed ? "mt-8 space-y-4" : "mt-3 space-y-4"}
      onSubmit={(event) => {
        event.preventDefault();
        const typed = new FormData(event.currentTarget).get("email");
        void send(known ?? String(typed).trim());
      }}
    >
      {!known && (
        <TextField
          id="email"
          name="email"
          label={t("verifyEmail.emailLabel")}
          type="email"
          autoComplete="username"
          required
        />
      )}
      {error && <FormError>{error}</FormError>}
      <button
        type="submit"
        disabled={sending || wait > 0}
        className={actionClass(
          failed ? "primary" : "outline",
          "h-12 w-full text-base",
        )}
      >
        {sending
          ? t("verifyEmail.sending")
          : wait > 0
            ? t("verifyEmail.againIn", { seconds: wait })
            : failed
              ? t("verifyEmail.sendNew")
              : t("verifyEmail.sendAgain")}
      </button>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {!sent
          ? ""
          : simulated
            ? t("verifyEmail.sentHere")
            : t("verifyEmail.sent")}
      </p>
    </form>
  );
}
