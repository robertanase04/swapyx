import type { Metadata } from "next";
import { ChoiceRow, Toggle } from "@/components/account/controls";
import { AccountHeading, Panel, Pill } from "@/components/account/ui";
import { preferenceOptions, saveChoice, saveSwitch } from "@/modules/account";
import { getPreferences } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export const metadata: Metadata = { title: "Preferences · Swapyx" };

function timeZones(current: string) {
  const all = new Set([current, ...Intl.supportedValuesOf("timeZone")]);
  return [...all].sort().map((zone) => ({
    value: zone,
    label: zone.replaceAll("_", " "),
  }));
}

export default async function PreferencesPage() {
  const member = await requireMember("/account/preferences");
  const preferences = await getPreferences(member.id);

  return (
    <>
      <AccountHeading
        title="Preferences"
        description="How Swapyx looks to you, and the swaps you're open to. Changes save as you make them."
      />

      <Panel
        title="Region"
        action={<Pill tone="neutral">Saved, not used yet</Pill>}
      >
        <ChoiceRow
          label="Language"
          value={preferences.locale}
          options={preferenceOptions.locale}
          action={saveChoice.bind(null, "locale")}
        />
        <ChoiceRow
          label="Currency"
          hint="For plan and top-up prices"
          value={preferences.currency}
          options={preferenceOptions.currency}
          action={saveChoice.bind(null, "currency")}
        />
        <ChoiceRow
          label="Time zone"
          value={preferences.timeZone}
          options={timeZones(preferences.timeZone)}
          action={saveChoice.bind(null, "timeZone")}
        />
        <ChoiceRow
          label="Units"
          value={preferences.units}
          options={preferenceOptions.units}
          action={saveChoice.bind(null, "units")}
        />
      </Panel>

      <Panel
        className="mt-6"
        title="Swap rules"
        description="Which requests you want to get."
        action={<Pill tone="neutral">Saved, not used yet</Pill>}
      >
        <ChoiceRow
          label="Shortest stay you accept"
          value={String(preferences.minStayWeeks)}
          options={preferenceOptions.minStayWeeks}
          action={saveChoice.bind(null, "minStayWeeks")}
        />
        <div className="flex items-center justify-between gap-4 border-t pt-4">
          <div>
            <p className="font-medium">Only verified members can ask</p>
            <p className="text-sm text-muted-foreground">
              Fewer requests, all from members whose ID was checked
            </p>
          </div>
          <Toggle
            hideLabel
            label="Only verified members can ask"
            defaultOn={preferences.verifiedOnlyRequests}
            action={saveSwitch.bind(null, "verifiedOnlyRequests")}
          />
        </div>
      </Panel>
    </>
  );
}
