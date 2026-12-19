import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { Toggle } from "@/components/account/controls";
import { AccountHeading, Panel } from "@/components/account/ui";
import {
  channels,
  notificationCategories,
  notificationDefaults,
} from "@/modules/account";

export const metadata: Metadata = { title: "Notifications · Swapyx" };

export default function NotificationsPage() {
  return (
    <>
      <AccountHeading
        title="Notifications"
        description="Choose what we send you, and where."
      />

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left">
            <thead>
              <tr className="text-sm text-muted-foreground">
                <th scope="col" className="pb-3 font-medium">
                  <span className="sr-only">Topic</span>
                </th>
                {channels.map((channel) => (
                  <th
                    key={channel.id}
                    scope="col"
                    className="w-20 pb-3 text-center font-medium"
                  >
                    {channel.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notificationCategories.map((category) => (
                <tr key={category.id} className="border-t">
                  <th scope="row" className="py-4 pr-4 font-normal">
                    <span className="block font-medium">{category.label}</span>
                    <span className="block text-sm text-muted-foreground">
                      {category.detail}
                    </span>
                  </th>
                  {channels.map((channel) => (
                    <td key={channel.id} className="py-4 text-center">
                      <Toggle
                        hideLabel
                        label={`${category.label} by ${channel.label}`}
                        defaultOn={notificationDefaults[category.id]?.includes(
                          channel.id,
                        )}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t">
                <th scope="row" className="py-4 pr-4 font-normal">
                  <span className="flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="size-4 text-success" aria-hidden />{" "}
                    Security alerts
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    New sign-ins and account changes. Always on.
                  </span>
                </th>
                {channels.map((channel) => (
                  <td key={channel.id} className="py-4 text-center">
                    <Toggle
                      hideLabel
                      locked
                      label={`Security alerts by ${channel.label}, always on`}
                      defaultOn={channel.id !== "sms"}
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-6" title="Quiet time">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">No push at night</p>
              <p className="text-sm text-muted-foreground">
                22:00 to 08:00 in your time zone
              </p>
            </div>
            <Toggle hideLabel label="No push at night" defaultOn />
          </div>
          <div className="flex items-center justify-between gap-4 border-t pt-4">
            <div>
              <p className="font-medium">Pause everything for a week</p>
              <p className="text-sm text-muted-foreground">
                Except security alerts and confirmed trip details
              </p>
            </div>
            <Toggle hideLabel label="Pause everything for a week" />
          </div>
        </div>
      </Panel>
    </>
  );
}
