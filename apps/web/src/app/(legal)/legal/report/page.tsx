import type { Metadata } from "next";
import Link from "next/link";
import { ReportForm } from "@/components/legal/report-form";
import { siteUrl } from "@/lib/site-url";
import type { Member } from "@/modules/account";
import { getMember } from "@/modules/auth/server";
import { operator } from "@/modules/legal";
import { getConversationSwap } from "@/modules/messages/server";
import { getHomeDetail } from "@/modules/search/server";

export const metadata: Metadata = {
  title: "Report content or a member · Swapyx",
  description: "Tell Swapyx about illegal content or a breach of its rules.",
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** What a report link points to, if this visitor may see it. */
async function findSubject(
  params: Record<string, string | string[] | undefined>,
  member: Member | null,
) {
  const { home: homeId, conversation: conversationId } = params;
  if (typeof homeId === "string" && UUID.test(homeId)) {
    const home = await getHomeDetail(homeId, member?.id ?? null);
    return (
      home && {
        url: `${siteUrl()}/homes/${homeId}`,
        label: `${home.host.name}, “${home.title}” in ${home.city}`,
      }
    );
  }
  if (
    member &&
    typeof conversationId === "string" &&
    UUID.test(conversationId)
  ) {
    const swap = await getConversationSwap(member.id, conversationId);
    return (
      swap && {
        url: `${siteUrl()}/messages/${conversationId}`,
        label: `${swap.other.name} and your conversation`,
      }
    );
  }
  return null;
}

export default async function ReportPage({
  searchParams,
}: PageProps<"/legal/report">) {
  const member = await getMember();
  const about = await findSubject(await searchParams, member);
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Report content or a member
      </h1>
      <p className="mt-3 max-w-[62ch] text-muted-foreground">
        Tell us about a listing, profile, review or message that is illegal or
        breaks our{" "}
        <Link
          href="/legal/community"
          className="font-medium text-primary hover:underline"
        >
          Community Guidelines
        </Link>
        . You don&apos;t need an account. We review every report, tell you what
        we decided, and never tell the member who reported them.
      </p>
      <p className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm">
        <strong>If someone is in danger, call 112 first.</strong> For an urgent
        problem during a stay, also write to{" "}
        <a
          href={`mailto:${operator.safetyEmail}`}
          className="font-medium underline"
        >
          {operator.safetyEmail}
        </a>
        .
      </p>
      <div className="mt-10">
        <ReportForm
          key={about?.url}
          fallbackEmail={operator.safetyEmail}
          about={about}
          reporter={
            member ? { name: member.name, email: member.email } : undefined
          }
        />
      </div>
    </div>
  );
}
