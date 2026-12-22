import {
  AlertTriangle,
  Laptop,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import type { Metadata } from "next";
import { cn } from "cn";
import {
  AccountHeading,
  ComingSoon,
  Panel,
  Pill,
  Row,
  actionClass,
} from "@/components/account/ui";
import { ActionButton } from "@/components/app/action-button";
import { ago } from "@/lib/format";
import { signOutDevice, signOutOtherDevices } from "@/modules/account";
import { getSecurity } from "@/modules/account/server";
import { getSession, requireMember } from "@/modules/auth/server";

export const metadata: Metadata = { title: "Login and security · Swapyx" };

const providers = [
  { id: "google", label: "Google" },
  { id: "apple", label: "Apple" },
  { id: "linkedin", label: "LinkedIn" },
];

export default async function SecurityPage() {
  const member = await requireMember("/account/security");
  const session = await getSession();
  const security = await getSecurity(member.id, session?.session.token ?? null);
  const checks = [
    { label: "Password", done: security.hasPassword },
    { label: "Two-step sign-in", done: security.twoFactor },
    { label: "A passkey", done: security.passkeys > 0 },
    { label: "Verified email", done: security.emailVerified },
  ];
  const score = checks.filter((check) => check.done).length;

  return (
    <>
      <AccountHeading
        title="Login and security"
        description="How you sign in, and where you're signed in now."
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
          value={security.hasPassword ? "Set" : "Not set"}
          muted
          action={<ComingSoon />}
        />
        <Row
          label="Passkeys"
          value={
            security.passkeys
              ? `${security.passkeys} saved`
              : "Sign in with your fingerprint or face, no password needed"
          }
          muted
          action={<ComingSoon />}
        />
        <Row
          id="two-factor"
          label="Two-step sign-in"
          value={
            security.twoFactor
              ? "On"
              : "Off. Add a code from an authenticator app."
          }
          muted
          action={<ComingSoon />}
        />
      </Panel>

      <Panel
        className="mt-6"
        title="Connected accounts"
        description="Sign in with these instead of a password."
      >
        {providers.map((provider) => (
          <Row
            key={provider.id}
            label={provider.label}
            value={
              security.providers.has(provider.id)
                ? "Connected"
                : "Not connected"
            }
            muted
            action={<ComingSoon />}
          />
        ))}
      </Panel>

      <Panel
        className="mt-6"
        title="Where you're signed in"
        action={
          security.sessions.length > 1 && (
            <ActionButton
              action={signOutOtherDevices}
              className={actionClass("outline")}
            >
              Sign out everywhere else
            </ActionButton>
          )
        }
      >
        <ul>
          {security.sessions.map((session) => {
            const Icon = session.device.phone ? Smartphone : Laptop;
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
                    {session.device.name}
                    {session.current && <Pill tone="brand">This device</Pill>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {session.current
                      ? "Active now"
                      : `Last used ${ago(session.lastActive)}`}
                  </p>
                </div>
                {!session.current && (
                  <ActionButton
                    action={signOutDevice.bind(null, session.id)}
                    label={`Sign out ${session.device.name}`}
                    className={actionClass("ghost", "px-3")}
                  >
                    <LogOut className="size-4" aria-hidden />
                  </ActionButton>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel
        className="mt-6"
        title="Recent activity"
        description="Something you don't recognise? Sign out everywhere else, then contact us."
      >
        <ol className="relative space-y-4 border-l pl-6">
          {security.activity.length === 0 && (
            <li className="text-sm text-muted-foreground">Nothing yet.</li>
          )}
          {security.activity.map((item) => (
            <li key={item.id} className="relative">
              <span
                className={cn(
                  "absolute top-1 -left-[31px] flex size-4 items-center justify-center rounded-full ring-4 ring-card",
                  item.alert ? "bg-warning" : "bg-primary",
                )}
                aria-hidden
              />
              <p className="flex items-center gap-2 font-medium">
                {item.label}
                {item.alert && (
                  <AlertTriangle
                    className="size-4 text-warning"
                    aria-label="Worth a look"
                  />
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {item.detail} · {ago(item.when)}
              </p>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}
