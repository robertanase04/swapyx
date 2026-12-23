import {
  AlertTriangle,
  Laptop,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { cn } from "cn";
import {
  AccountHeading,
  ComingSoon,
  Panel,
  Pill,
  Row,
  actionClass,
} from "@/components/account/ui";
import {
  PasskeysRow,
  PasswordRow,
  TwoStepRow,
} from "@/components/account/security-controls";
import { ActionButton } from "@/components/app/action-button";
import { datesIn } from "@/lib/dates";
import { signOutDevice, signOutOtherDevices } from "@/modules/account";
import { getSecurity } from "@/modules/account/server";
import { getSession, requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("security")} · Swapyx` };
}

const providers = [
  { id: "google", label: "Google" },
  { id: "apple", label: "Apple" },
  { id: "linkedin", label: "LinkedIn" },
];

export default async function SecurityPage() {
  const member = await requireMember("/account/security");
  const t = await getTranslations("security");
  const sections = await getTranslations("account");
  const { ago, date } = datesIn(await getLocale());
  const session = await getSession();
  const security = await getSecurity(member.id, session?.session.token ?? null);
  const checks = [
    { label: t("password"), done: security.hasPassword },
    { label: t("twoStep"), done: security.twoFactor },
    { label: t("aPasskey"), done: security.passkeys.length > 0 },
    { label: t("verifiedEmail"), done: security.emailVerified },
  ];
  const score = checks.filter((check) => check.done).length;

  return (
    <>
      <AccountHeading title={sections("security")} description={t("intro")} />

      <Panel>
        <div className="flex flex-wrap items-center gap-5">
          <div
            className={cn(
              "relative flex size-16 shrink-0 items-center justify-center rounded-2xl",
              score === checks.length
                ? "bg-success-soft text-success"
                : "bg-warning-soft text-warning",
            )}
          >
            <ShieldCheck className="size-8" aria-hidden />
          </div>
          <div className="flex-1">
            <p className="font-display text-xl font-semibold">
              {t("checkup", { score, total: checks.length })}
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

      <Panel className="mt-6" title={t("signingIn")}>
        <PasswordRow hasPassword={security.hasPassword} />
        <PasskeysRow
          passkeys={security.passkeys.map((passkey) => ({
            id: passkey.id,
            name: passkey.name ?? t("aPasskey"),
            added: passkey.createdAt
              ? t("addedOn", { date: date(passkey.createdAt) })
              : "",
          }))}
          deviceName={
            security.sessions.find((open) => open.current)?.device.name ??
            t("aPasskey")
          }
        />
        <TwoStepRow
          on={security.twoFactor}
          hasPassword={security.hasPassword}
        />
      </Panel>

      <Panel
        className="mt-6"
        title={t("connected")}
        description={t("connectedHint")}
      >
        {providers.map((provider) => (
          <Row
            key={provider.id}
            label={provider.label}
            value={t(
              security.providers.has(provider.id)
                ? "isConnected"
                : "notConnected",
            )}
            muted
            action={<ComingSoon />}
          />
        ))}
      </Panel>

      <Panel
        className="mt-6"
        title={t("where")}
        action={
          security.sessions.length > 1 && (
            <ActionButton
              action={signOutOtherDevices}
              className={actionClass("outline")}
            >
              {t("signOutElsewhere")}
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
                    {session.current && (
                      <Pill tone="brand">{t("thisDevice")}</Pill>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {session.current
                      ? t("activeNow")
                      : t("lastUsed", { when: ago(session.lastActive) })}
                  </p>
                </div>
                {!session.current && (
                  <ActionButton
                    action={signOutDevice.bind(null, session.id)}
                    label={t("signOutDevice", {
                      device: session.device.name,
                    })}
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

      <Panel className="mt-6" title={t("recent")} description={t("recentHint")}>
        <ol className="relative space-y-4 border-l pl-6">
          {security.activity.length === 0 && (
            <li className="text-sm text-muted-foreground">{t("nothing")}</li>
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
                    aria-label={t("worthALook")}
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
