import { Download } from "lucide-react";
import type { Metadata } from "next";
import { OneShotButton, Toggle } from "@/components/account/controls";
import { AccountHeading, Panel } from "@/components/account/ui";
import { DeleteAccount } from "./delete-account";

export const metadata: Metadata = { title: "Privacy and data · Swapyx" };

const switches = [
  {
    label: "Show my profile in search engines",
    hint: "Google and others can list your public profile and home",
    on: true,
  },
  {
    label: "Read receipts",
    hint: "Others see when you've read their messages",
    on: true,
  },
  {
    label: "Show my neighbourhood before a swap is confirmed",
    hint: "Off shows only the city",
    on: true,
  },
  {
    label: "Help improve Swapyx with usage data",
    hint: "Anonymous, never sold, never used for ads",
    on: false,
  },
];

export default function PrivacyPage() {
  return (
    <>
      <AccountHeading
        title="Privacy and data"
        description="You decide what others see. Your data is yours to take or delete."
      />

      <Panel title="Visibility">
        {switches.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
          >
            <div>
              <p className="font-medium">{item.label}</p>
              <p className="text-sm text-muted-foreground">{item.hint}</p>
            </div>
            <Toggle hideLabel label={item.label} defaultOn={item.on} />
          </div>
        ))}
      </Panel>

      <Panel
        className="mt-6"
        title="Download your data"
        description="Your profile, homes, swaps, messages, reviews and points history, as a ZIP of JSON files. We email you a link within 48 hours; it works for 7 days."
      >
        <OneShotButton
          idle="Request a copy"
          done="Requested. We'll email you"
        />
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Download className="size-3.5" aria-hidden /> Last copy: never
        </p>
      </Panel>

      <Panel
        className="mt-6 ring-1 ring-destructive/20"
        title="Close your account"
      >
        <DeleteAccount />
      </Panel>
    </>
  );
}
