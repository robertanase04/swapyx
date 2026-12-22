"use client";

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
  const address = useAddress();
  return address ? (
    <strong className="font-semibold break-words text-foreground">
      {address}
    </strong>
  ) : (
    "your email address"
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

  // Confirmed in another tab? Coming back here moves this one on too.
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
        // Drops ?problem=link, and shows the new e-mail on the test version.
        router.replace(withNext("/verify-email", next));
        router.refresh();
      } else {
        setError(
          result.error.status === 429
            ? "Too many attempts. Wait a minute, then try again."
            : "We couldn't send it. Check the address and try again.",
        );
      }
    } catch {
      setError("Check your connection and try again.");
    }
    setSending(false);
  }

  return (
    <form
      method="post"
      className="mt-8 space-y-4"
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
          label="Email you signed up with"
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
          ? "Sending…"
          : wait > 0
            ? `Send again in ${wait} s`
            : failed
              ? "Send a new link"
              : "Send it again"}
      </button>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {!sent
          ? ""
          : simulated
            ? "A new link is ready above."
            : "Sent. If you don't see it in a minute, look in your spam folder."}
      </p>
    </form>
  );
}
