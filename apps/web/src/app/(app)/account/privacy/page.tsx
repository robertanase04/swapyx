import type { Metadata } from "next";
import { Toggle } from "@/components/account/controls";
import { AccountHeading, ComingSoon, Panel } from "@/components/account/ui";
import { formatDate } from "@/lib/format";
import { saveSwitch } from "@/modules/account";
import { getPreferences } from "@/modules/account/server";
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
  const preferences = await getPreferences(member.id);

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
        title="Close your account"
        action={member.deleteAfter ? undefined : <ComingSoon />}
      >
        {member.deleteAfter ? (
          <p className="rounded-xl bg-warning-soft p-4 text-sm text-warning">
            Your account closes on {formatDate(member.deleteAfter)}. Contact us
            before then if you want to keep it.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Your profile and home are hidden at once, and you have 30 days to
            change your mind. After that your personal data is deleted.
          </p>
        )}
      </Panel>
    </>
  );
}
