import type { Metadata } from "next";
import { Toggle } from "@/components/account/controls";
import { AccountHeading, Panel } from "@/components/account/ui";

export const metadata: Metadata = { title: "Preferences · Swapyx" };

function Select({
  label,
  options,
  defaultValue,
  hint,
}: {
  label: string;
  options: string[];
  defaultValue: string;
  hint?: string;
}) {
  return (
    <label className="block border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <span className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block font-medium">{label}</span>
          {hint && (
            <span className="block text-sm text-muted-foreground">{hint}</span>
          )}
        </span>
        <select
          defaultValue={defaultValue}
          className="h-10 min-w-48 rounded-xl border border-input bg-card px-3 font-medium"
        >
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </span>
    </label>
  );
}

function SwitchRow({
  label,
  hint,
  on,
}: {
  label: string;
  hint: string;
  on?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <Toggle hideLabel label={label} defaultOn={on} />
    </div>
  );
}

export default function PreferencesPage() {
  return (
    <>
      <AccountHeading
        title="Preferences"
        description="How Swapyx looks to you, and the swaps you're open to."
      />

      <Panel title="Region">
        <Select
          label="Language"
          options={["English", "Română", "Español", "Português", "Deutsch"]}
          defaultValue="English"
        />
        <Select
          label="Currency"
          options={["EUR, €", "USD, $", "RON, lei", "GBP, £"]}
          defaultValue="EUR, €"
          hint="For plan and top-up prices"
        />
        <Select
          label="Time zone"
          options={[
            "Europe/Bucharest (UTC+2)",
            "Europe/Lisbon (UTC+0)",
            "Europe/Berlin (UTC+1)",
          ]}
          defaultValue="Europe/Bucharest (UTC+2)"
          hint="Changes when you travel, if you allow it in the app"
        />
        <Select
          label="Units"
          options={["Metric (m², km)", "Imperial (ft², mi)"]}
          defaultValue="Metric (m², km)"
        />
      </Panel>

      <Panel
        className="mt-6"
        title="Swap rules"
        description="Requests that don't fit these never reach you."
      >
        <Select
          label="Shortest stay you accept"
          options={["1 week", "2 weeks", "3 weeks", "1 month", "2 months"]}
          defaultValue="2 weeks"
        />
        <SwitchRow
          label="Only verified members can ask"
          hint="Fewer requests, all from members whose ID was checked"
        />
        <SwitchRow
          label="Accept stays with points"
          hint="Guests can stay without a direct swap; you earn points"
          on
        />
        <SwitchRow
          label="Decline overlapping requests for me"
          hint="With a short note, when the dates clash with a confirmed swap"
          on
        />
      </Panel>
    </>
  );
}
