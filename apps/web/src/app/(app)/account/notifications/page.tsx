import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { Toggle } from "@/components/account/controls";
import { AccountHeading, Panel } from "@/components/account/ui";
import {
  channels,
  notificationCategories,
  saveNotification,
} from "@/modules/account";
import { getNotificationSwitches } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export const metadata: Metadata = { title: "Notifications · Swapyx" };

export default async function NotificationsPage() {
  const member = await requireMember("/account/notifications");
  const switches = await getNotificationSwitches(member.id);

  return (
    <>
      <AccountHeading
        title="Notifications"
        description="Choose what we send you, and where. Push and SMS start with the phone apps; your choices are kept until then."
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
                        defaultOn={switches[category.id][channel.id]}
                        action={saveNotification.bind(
                          null,
                          category.id,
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
    </>
  );
}
