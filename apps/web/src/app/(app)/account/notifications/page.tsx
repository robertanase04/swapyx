import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Toggle } from "@/components/account/controls";
import { AccountHeading, Panel } from "@/components/account/ui";
import {
  channels,
  notificationCategories,
  saveNotification,
} from "@/modules/account";
import { getNotificationSwitches } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("notifications")} · Swapyx` };
}

export default async function NotificationsPage() {
  const member = await requireMember("/account/notifications");
  const t = await getTranslations("notifications");
  const sections = await getTranslations("account");
  const switches = await getNotificationSwitches(member.id);

  return (
    <>
      <AccountHeading
        title={sections("notifications")}
        description={t("intro")}
      />

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-sm text-muted-foreground">
                <th scope="col" className="pb-3 font-medium">
                  <span className="sr-only">{t("topic")}</span>
                </th>
                {channels.map((channel) => (
                  <th
                    key={channel}
                    scope="col"
                    className="w-14 pb-3 text-center text-xs font-medium sm:w-20 sm:text-sm"
                  >
                    {t(channel)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notificationCategories.map((category) => (
                <tr key={category} className="border-t">
                  <th scope="row" className="py-4 pr-2 font-normal sm:pr-4">
                    <span className="block font-medium">{t(category)}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t(`${category}Hint`)}
                    </span>
                  </th>
                  {channels.map((channel) => (
                    <td key={channel} className="py-4 text-center">
                      <Toggle
                        hideLabel
                        label={t("by", {
                          topic: t(category),
                          channel: t(channel),
                        })}
                        defaultOn={switches[category][channel]}
                        action={saveNotification.bind(null, category, channel)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t">
                <th scope="row" className="py-4 pr-2 font-normal sm:pr-4">
                  <span className="flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="size-4 text-success" aria-hidden />{" "}
                    {t("security")}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t("securityHint")}
                  </span>
                </th>
                {channels.map((channel) => (
                  <td key={channel} className="py-4 text-center">
                    <Toggle
                      hideLabel
                      locked
                      label={t("alwaysOn", { channel: t(channel) })}
                      defaultOn={channel !== "sms"}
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
