import type { Metadata } from "next";
import { getMember } from "@/modules/auth/server";
import { getInbox } from "@/modules/messages/server";
import { InboxList } from "./inbox-list";
import { MessagesFrame } from "./messages-frame";

export const metadata: Metadata = { title: "Messages · Swapyx" };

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
