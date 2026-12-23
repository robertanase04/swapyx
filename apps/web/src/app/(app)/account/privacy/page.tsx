import { CLOSING_DAYS, closingPreview } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import type { Metadata } from "next";
import { Toggle } from "@/components/account/controls";
import { CloseAccount, KeepAccount } from "@/components/account/close-account";
import { AccountHeading, ComingSoon, Panel } from "@/components/account/ui";
import { formatDate } from "@/lib/format";
import { saveSwitch } from "@/modules/account";
import { getPreferences, getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export const metadata: Metadata = { title: "Privacy and data · Swapyx" };

const switches = [
  {
    name: "profileInSearchEngines",
    label: "Show my profile in search engines",
    hint: "Google and others can list your public profile and home",
  },
  {
    name: "readReceipts",
    label: "Read receipts",
    hint: "Others see when you've read their messages",
  },
] as const;

export default async function PrivacyPage() {
  const member = await requireMember("/account/privacy");
  const closing = member.deleteAfter !== null;
  const [preferences, { plan }, ending] = await Promise.all([
    getPreferences(member.id),
    getWallet(member.id),
    closing ? null : closingPreview(getDb(), member.id),
  ]);
  const planEnds = plan.pro && plan.until ? formatDate(plan.until) : null;

  return (
    <>
      <AccountHeading
        title="Privacy and data"
        description="You decide what others see. Your data is yours to take or delete."
      />

      <Panel title="Visibility">
        {switches.map((item) => (
          <div
            key={item.name}
            className="flex items-center justify-between gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
          >
            <div>
              <p className="font-medium">{item.label}</p>
              <p className="text-sm text-muted-foreground">{item.hint}</p>
            </div>
            <Toggle
              hideLabel
              label={item.label}
              defaultOn={preferences[item.name]}
              action={saveSwitch.bind(null, item.name)}
            />
          </div>
        ))}
      </Panel>

      <Panel
        className="mt-6"
        title="Download your data"
        action={<ComingSoon />}
      >
        <p className="text-sm text-muted-foreground">
          Your profile, homes, swaps, messages, reviews and points history, in
          one file.
        </p>
      </Panel>

      <Panel
        className="mt-6 ring-1 ring-destructive/20"
        id="close"
        title="Close your account"
      >
        {member.deleteAfter ? (
          <>
            <p className="rounded-xl bg-warning-soft p-4 text-sm text-warning">
              Your account closes on {formatDate(member.deleteAfter)}. Until
              then you can keep it: your profile and homes show again.
              {plan.pro &&
                plan.ends &&
                planEnds &&
                ` Your membership ends on ${planEnds} and isn't charged again; to keep that too, turn renewing back on under Membership.`}
            </p>
            <div className="mt-4">
              <KeepAccount />
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Your profile and homes are hidden at once, and you have{" "}
              {CLOSING_DAYS} days to change your mind. After that your personal
              data is deleted.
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
