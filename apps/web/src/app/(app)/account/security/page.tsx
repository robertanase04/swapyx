import {
  AlertTriangle,
  Fingerprint,
  KeyRound,
  Laptop,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import type { Metadata } from "next";
import { cn } from "cn";
import { OneShotButton } from "@/components/account/controls";
import {
  AccountHeading,
  Panel,
  Pill,
  Row,
  actionClass,
} from "@/components/account/ui";
import { security } from "@/modules/account";

export const metadata: Metadata = { title: "Login and security · Swapyx" };

export default function SecurityPage() {
  const checks = [
    { label: "Strong password", done: true },
    { label: "Two-step sign-in", done: security.twoFactor },
    { label: "A passkey", done: security.passkeys.length > 0 },
    { label: "Verified email", done: true },
  ];
  const score = checks.filter((check) => check.done).length;

  return (
    <>
      <AccountHeading
        title="Login and security"
        description="Changes here ask for your password again, and we email you about each one."
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-5">
          <div className="relative flex size-16 items-center justify-center rounded-2xl bg-warning-soft">
            <ShieldCheck className="size-8 text-warning" aria-hidden />
          </div>
          <div className="flex-1">
            <p className="font-display text-xl font-semibold">
              Security checkup: {score} of {checks.length}
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {checks.map((check) => (
                <li key={check.label}>
                  <Pill tone={check.done ? "good" : "warn"}>{check.label}</Pill>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      <Panel className="mt-6" title="Signing in">
        <Row
          label="Password"
          value={`Changed ${security.passwordChanged}`}
          muted
          action={
            <button type="button" className={actionClass("outline")}>
              Change
            </button>
          }
        />
        <Row
          label="Passkeys"
          value={
            security.passkeys.length
              ? `${security.passkeys.length} saved`
              : "Sign in with your fingerprint or face, no password needed"
          }
          muted
          action={
            <button type="button" className={actionClass("outline")}>
              <Fingerprint className="size-4" aria-hidden /> Add passkey
            </button>
          }
        />
        <Row
          id="two-factor"
          label="Two-step sign-in"
          value={
            security.twoFactor ? (
              <Pill tone="good">On</Pill>
            ) : (
              <span className="text-muted-foreground">
                Off. Add a code from an authenticator app.
              </span>
            )
          }
          action={
            <button
              type="button"
              className={actionClass(
                security.twoFactor ? "outline" : "primary",
              )}
            >
              <KeyRound className="size-4" aria-hidden />{" "}
              {security.twoFactor ? "Manage" : "Turn on"}
            </button>
          }
        />
      </Panel>

      <Panel
        className="mt-6"
        title="Connected accounts"
        description="Sign in with these instead of a password."
      >
        {security.connected.map((item) => (
          <Row
            key={item.provider}
            label={item.provider}
            value={item.connected ? item.account : "Not connected"}
            muted
            action={
              <button
                type="button"
                className={actionClass(item.connected ? "ghost" : "outline")}
              >
                {item.connected ? "Disconnect" : "Connect"}
              </button>
            }
          />
        ))}
      </Panel>

      <Panel
        className="mt-6"
        title="Where you're signed in"
        action={
          <OneShotButton
            idle="Sign out everywhere else"
            done="Signed out of 2 devices"
          />
        }
      >
        <ul>
          {security.sessions.map((session) => {
            const Icon = session.kind === "phone" ? Smartphone : Laptop;
            return (
              <li
                key={session.id}
                className="flex items-center gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {session.device}
                    {session.current && <Pill tone="brand">This device</Pill>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {session.place} · {session.lastActive}
                  </p>
                </div>
                {!session.current && (
                  <button
                    type="button"
                    aria-label={`Sign out ${session.device}`}
                    className={actionClass("ghost", "px-3")}
                  >
                    <LogOut className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel
        className="mt-6"
        title="Recent activity"
        description="Something you don't recognise? Change your password and sign out everywhere."
      >
        <ol className="relative space-y-4 border-l pl-6">
          {security.activity.map((item) => (
            <li key={item.event + item.when} className="relative">
              <span
                className={cn(
                  "absolute top-1 -left-[31px] flex size-4 items-center justify-center rounded-full ring-4 ring-card",
                  item.alert ? "bg-warning" : "bg-primary",
                )}
                aria-hidden
              />
              <p className="flex items-center gap-2 font-medium">
                {item.event}
                {item.alert && (
                  <AlertTriangle
                    className="size-4 text-warning"
                    aria-label="Worth a look"
                  />
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {item.detail} · {item.when}
              </p>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}
