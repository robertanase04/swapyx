import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getMember } from "@/modules/auth/server";
import { getInbox } from "@/modules/messages/server";
import { InboxList } from "./inbox-list";
import { MessagesFrame } from "./messages-frame";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: `${t("metaTitle")} · Swapyx` };
}

export default async function MessagesLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const member = await getMember();
  // The pages send whoever isn't signed in to do that first.
  if (!member) return children;
  return (
    <MessagesFrame inbox={<InboxList entries={await getInbox(member.id)} />}>
      {children}
    </MessagesFrame>
  );
}
