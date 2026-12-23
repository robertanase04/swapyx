"use client";

import { authClient } from "@swapyx/auth/client";
import { Copy, Download, KeyRound, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { renderSVG } from "uqr";
import { authLinkClass } from "@/components/auth/auth-shell";
import {
  FormError,
  NewPasswordFields,
  PasswordField,
  TextField,
  newPasswordProblem,
} from "@/components/auth/fields";
import { authProblem } from "@/lib/auth-problem";
import { Expander } from "./expander";
import { actionClass } from "./ui";

type AuthAnswer<T> = {
  data: T | null;
  error: { status?: number; code?: string } | null;
};

/** Runs one call to the sign-in service and keeps why it was refused. */
function useAuthCall() {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call<T>(ask: () => Promise<AuthAnswer<T>>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const result = await ask();
      if (!result.error) return result.data;
      setError(t(authProblem(result.error)));
    } catch {
      setError(t("errors.connection"));
    } finally {
      setBusy(false);
    }
    return null;
  }
  return { busy, error, setError, call };
}

/** Members who joined with Google or Apple have no password to type. */
function NeedsPassword() {
  const t = useTranslations("security");
  return (
    <p className="text-sm text-muted-foreground">
      {t.rich("needsPassword", {
        link: (chunks) => (
          <Link href="/forgot-password" className={authLinkClass}>
            {chunks}
          </Link>
        ),
      })}
    </p>
  );
}

export function PasswordRow({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [changed, setChanged] = useState(false);
  const { busy, error, setError, call } = useAuthCall();

  return (
    <Expander
      label={t("security.password")}
      value={
        <span role="status">
          {t(
            changed
              ? "security.passwordChanged"
              : hasPassword
                ? "security.set"
                : "security.notSet",
          )}
        </span>
      }
      openLabel={t(hasPassword ? "controls.edit" : "controls.add")}
    >
      {(close) =>
        hasPassword ? (
          <form
            method="post"
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const problem = newPasswordProblem(form);
              if (problem) return setError(t(problem));
              const done = await call(() =>
                authClient.changePassword({
                  currentPassword: String(form.get("current-password")),
                  newPassword: String(form.get("password")),
                  revokeOtherSessions: true,
                }),
              );
              if (!done) return;
              setChanged(true);
              close();
              router.refresh();
            }}
          >
            <PasswordField
              id="current-password"
              name="current-password"
              label={t("security.currentPassword")}
              autoComplete="current-password"
              autoFocus
              required
            />
            <NewPasswordFields label={t("resetPassword.newPassword")} />
            <p className="text-sm text-muted-foreground">
              {t("security.passwordSignsOut")}
            </p>
            {error && <FormError>{error}</FormError>}
            <button
              type="submit"
              disabled={busy}
              className={actionClass("primary")}
            >
              {t(busy ? "controls.saving" : "controls.save")}
            </button>
          </form>
        ) : (
          <NeedsPassword />
        )
      }
    </Expander>
  );
}

// ── Two steps ───────────────────────────────────────────────────────────

function PasswordFirst({
  hint,
  submit,
  danger = false,
  busy,
  error,
  onPassword,
}: {
  hint: string;
  submit: string;
  danger?: boolean;
  busy: boolean;
  error: string | null;
  onPassword: (password: string) => void;
}) {
  const t = useTranslations("security");
  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        onPassword(String(form.get("two-step-password")));
      }}
    >
      <p className="text-sm text-muted-foreground">{hint}</p>
      <PasswordField
        id="two-step-password"
        name="two-step-password"
        label={t("currentPassword")}
        autoComplete="current-password"
        autoFocus
        required
      />
      {error && <FormError>{error}</FormError>}
      <button
        type="submit"
        disabled={busy}
        className={actionClass(danger ? "danger" : "primary")}
      >
        {submit}
      </button>
    </form>
  );
}

function BackupCodes({
  codes,
  onDone,
}: {
  codes: string[];
  onDone: () => void;
}) {
  const t = useTranslations("security");
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");
  return (
    <div className="space-y-4" role="status">
      <div>
        <p className="font-medium">{t("backupTitle")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t("backupHint")}</p>
      </div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl bg-secondary px-4 py-3 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
          className={actionClass("outline")}
        >
          <Copy className="size-4" aria-hidden />
          {t(copied ? "copied" : "copy")}
        </button>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="swapyx-backup-codes.txt"
          className={actionClass("outline")}
        >
          <Download className="size-4" aria-hidden />
          {t("downloadCodes")}
        </a>
        <button
          type="button"
          onClick={onDone}
          className={actionClass("primary")}
        >
          {t("savedThem")}
        </button>
      </div>
    </div>
  );
}

function TurnOnTwoSteps({ close }: { close: () => void }) {
  const t = useTranslations("security");
  const router = useRouter();
  const { busy, error, call } = useAuthCall();
  const [setup, setSetup] = useState<{
    totpURI: string;
    backupCodes: string[];
  } | null>(null);
  const [on, setOn] = useState(false);

  if (!setup) {
    return (
      <PasswordFirst
        hint={t("twoStepIntro")}
        submit={t("continue")}
        busy={busy}
        error={error}
        onPassword={async (password) => {
          const data = await call(() =>
            authClient.twoFactor.enable({ password }),
          );
          if (data && "totpURI" in data) setSetup(data);
        }}
      />
    );
  }
  if (on) {
    return (
      <BackupCodes
        codes={setup.backupCodes}
        onDone={() => {
          close();
          router.refresh();
        }}
      />
    );
  }
  const key = new URL(setup.totpURI).searchParams.get("secret") ?? "";
  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const code = String(new FormData(event.currentTarget).get("code"));
        const done = await call(() =>
          authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, "") }),
        );
        if (done) setOn(true);
      }}
    >
      <p className="text-sm text-muted-foreground">{t("scan")}</p>
      <div
        role="img"
        aria-label={t("qrCode")}
        className="size-48 overflow-hidden rounded-xl border bg-white p-2 [&_svg]:size-full"
        // Drawn here from our own setup link; no outside text goes in.
        dangerouslySetInnerHTML={{
          __html: renderSVG(setup.totpURI, { border: 1 }),
        }}
      />
      <p className="text-sm text-muted-foreground">
        {t("orType")}{" "}
        <span className="font-mono break-all text-foreground">
          {key.match(/.{1,4}/g)?.join(" ")}
        </span>
      </p>
      <TextField
        id="code"
        name="code"
        label={t("appCode")}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,8}"
        required
      />
      {error && <FormError>{error}</FormError>}
      <button type="submit" disabled={busy} className={actionClass("primary")}>
        {t("turnOn")}
      </button>
    </form>
  );
}

function ManageTwoSteps({ close }: { close: () => void }) {
  const t = useTranslations("security");
  const router = useRouter();
  const { busy, error, setError, call } = useAuthCall();
  const [wants, setWants] = useState<"off" | "codes" | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);

  if (codes) return <BackupCodes codes={codes} onDone={close} />;
  if (!wants) {
    const pick = (what: "off" | "codes") => () => {
      setError(null);
      setWants(what);
    };
    return (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={pick("codes")}
          className={actionClass("outline")}
        >
          {t("newCodes")}
        </button>
        <button
          type="button"
          onClick={pick("off")}
          className={actionClass("dangerOutline")}
        >
          {t("turnOff")}
        </button>
      </div>
    );
  }
  const off = wants === "off";
  return (
    <PasswordFirst
      hint={t(off ? "turnOffHint" : "newCodesHint")}
      submit={t(off ? "turnOff" : "newCodes")}
      danger={off}
      busy={busy}
      error={error}
      onPassword={async (password) => {
        if (off) {
          if (!(await call(() => authClient.twoFactor.disable({ password }))))
            return;
          close();
          router.refresh();
          return;
        }
        const data = await call(() =>
          authClient.twoFactor.generateBackupCodes({ password }),
        );
        if (data) setCodes(data.backupCodes);
      }}
    />
  );
}

export function TwoStepRow({
  on,
  hasPassword,
}: {
  on: boolean;
  hasPassword: boolean;
}) {
  const t = useTranslations("security");
  return (
    <Expander
      id="two-factor"
      label={t("twoStep")}
      value={t(on ? "on" : "off")}
      openLabel={t(on ? "manage" : "turnOn")}
    >
      {(close) =>
        on ? (
          <ManageTwoSteps close={close} />
        ) : hasPassword ? (
          <TurnOnTwoSteps close={close} />
        ) : (
          <NeedsPassword />
        )
      }
    </Expander>
  );
}

// ── Passkeys ────────────────────────────────────────────────────────────

/** The browser's own window was closed: nothing to explain. */
const CANCELLED = new Set(["ERROR_CEREMONY_ABORTED", "AUTH_CANCELLED"]);

export function PasskeysRow({
  passkeys,
  deviceName,
}: {
  passkeys: { id: string; name: string; added: string }[];
  /** What a passkey made here is called, such as "Chrome on macOS". */
  deviceName: string;
}) {
  const t = useTranslations("security");
  const router = useRouter();
  const { busy, error, setError, call } = useAuthCall();

  async function add() {
    if (!window.PublicKeyCredential) return setError(t("noPasskeysHere"));
    const added = await call<unknown>(async () => {
      const result = await authClient.passkey.addPasskey({ name: deviceName });
      const code = result.error && "code" in result.error && result.error.code;
      if (code && CANCELLED.has(code)) return { data: null, error: null };
      if (code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
        return { data: "again" as const, error: null };
      }
      return result;
    });
    if (added === "again") setError(t("passkeyExists"));
    else if (added) router.refresh();
  }

  async function remove(id: string) {
    const done = await call(() => authClient.passkey.deletePasskey({ id }));
    if (done) router.refresh();
  }

  return (
    <div className="border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium">{t("passkeys")}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("passkeysHint")}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={add}
          aria-label={t("addPasskey")}
          className="shrink-0 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
        >
          {t("addPasskeyShort")}
        </button>
      </div>
      {passkeys.length > 0 && (
        <ul className="mt-3 space-y-2">
          {passkeys.map((passkey) => (
            <li
              key={passkey.id}
              className="flex items-center gap-3 rounded-xl bg-secondary/60 py-2 pr-2 pl-3"
            >
              <KeyRound
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{passkey.name}</p>
                <p className="text-muted-foreground">{passkey.added}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(passkey.id)}
                aria-label={t("removePasskey", { name: passkey.name })}
                className={actionClass("ghost", "px-3")}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div className="mt-3">
          <FormError>{error}</FormError>
        </div>
      )}
    </div>
  );
}
