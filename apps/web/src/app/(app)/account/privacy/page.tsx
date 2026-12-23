import { CLOSING_DAYS, closingPreview } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Toggle } from "@/components/account/controls";
import { CloseAccount, KeepAccount } from "@/components/account/close-account";
import { DownloadData } from "@/components/account/download-data";
import { AccountHeading, Panel } from "@/components/account/ui";
import { datesIn } from "@/lib/dates";
import { saveSwitch } from "@/modules/account";
import { getPreferences, getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("privacy")} · Swapyx` };
}

const switches = ["profileInSearchEngines", "readReceipts"] as const;

export default async function PrivacyPage() {
  const member = await requireMember("/account/privacy");
  const t = await getTranslations("privacy");
  const sections = await getTranslations("account");
  const dates = datesIn(await getLocale());
  const closing = member.deleteAfter !== null;
  const [preferences, { plan }, ending] = await Promise.all([
    getPreferences(member.id),
    getWallet(member.id),
    closing ? null : closingPreview(getDb(), member.id),
  ]);
  const planEnds = plan.pro && plan.until ? dates.date(plan.until) : null;

  return (
    <>
      <AccountHeading title={sections("privacy")} description={t("intro")} />

      <Panel title={t("visibility")}>
        {switches.map((name) => (
          <div
            key={name}
            className="flex items-center justify-between gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
          >
            <div>
              <p className="font-medium">{t(name)}</p>
              <p className="text-sm text-muted-foreground">
                {t(`${name}Hint`)}
              </p>
            </div>
            <Toggle
              hideLabel
              label={t(name)}
              defaultOn={preferences[name]}
              action={saveSwitch.bind(null, name)}
            />
          </div>
        ))}
      </Panel>

      <Panel className="mt-6" title={t("download")}>
        <p className="text-sm text-muted-foreground">{t("downloadHint")}</p>
        <DownloadData />
      </Panel>

      <Panel
        className="mt-6 ring-1 ring-destructive/20"
        id="close"
        title={t("close")}
      >
        {member.deleteAfter ? (
          <>
            <p className="rounded-xl bg-warning-soft p-4 text-sm text-warning">
              {t("closing", { date: dates.date(member.deleteAfter) })}
              {plan.pro &&
                plan.ends &&
                planEnds &&
                ` ${t("closingPlan", { date: planEnds })}`}
            </p>
            <div className="mt-4">
              <KeepAccount />
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {t("hidden", { days: CLOSING_DAYS })} {t("kept")}
            </p>
            <div className="mt-4">
              <CloseAccount
                days={CLOSING_DAYS}
                stays={ending?.stays ?? 0}
                requests={ending?.requests ?? 0}
                points={member.points.available + member.points.held}
                hasMembership={plan.pro}
                membershipEnds={planEnds}
                pastDue={plan.pastDue}
              />
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
