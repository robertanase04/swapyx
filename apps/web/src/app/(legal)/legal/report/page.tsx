import { getTranslations } from "next-intl/server";
import { ReportForm } from "@/components/legal/report-form";
import { pageMetadata } from "@/i18n/page-metadata";
import { SiteLink } from "@/i18n/site-link";
import { siteUrl } from "@/lib/site-url";
import type { Member } from "@/modules/account";
import { getMember } from "@/modules/auth/server";
import { operator } from "@/modules/legal";
import { getConversationSwap } from "@/modules/messages/server";
import { getPublicMember } from "@/modules/members/server";
import { getHomeDetail } from "@/modules/search/server";

export async function generateMetadata() {
  const t = await getTranslations("legal");
  return pageMetadata("/legal/report", {
    title: `${t("documents.report.title")} · Swapyx`,
    description: t("documents.report.summary"),
  });
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** What a report link points to, if this visitor may see it. */
async function findSubject(
  params: Record<string, string | string[] | undefined>,
  member: Member | null,
) {
  const t = await getTranslations("report");
  const {
    home: homeId,
    conversation: conversationId,
    member: memberId,
  } = params;
  if (typeof homeId === "string" && UUID.test(homeId)) {
    const home = await getHomeDetail(homeId, member?.id ?? null);
    return (
      home && {
        url: `${siteUrl()}/homes/${homeId}`,
        label: t("aboutHome", {
          name: home.host.name,
          title: home.title,
          city: home.city,
        }),
      }
    );
  }
  if (typeof memberId === "string" && UUID.test(memberId)) {
    const profile = await getPublicMember(memberId, member?.id ?? null);
    return (
      profile && {
        url: `${siteUrl()}/members/${memberId}`,
        label: t("aboutMember", { name: profile.name }),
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
        label: t("aboutConversation", { name: swap.other.name }),
      }
    );
  }
  return null;
}

export default async function ReportPage({
  searchParams,
}: PageProps<"/legal/report">) {
  const [member, t, legal] = await Promise.all([
    getMember(),
    getTranslations("report"),
    getTranslations("legal"),
  ]);
  const about = await findSubject(await searchParams, member);
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        {legal("documents.report.title")}
      </h1>
      <p className="mt-3 max-w-[62ch] text-muted-foreground">
        {t.rich("intro", {
          guidelines: (chunks) => (
            <SiteLink
              href="/legal/community"
              className="font-medium text-primary hover:underline"
            >
              {chunks}
            </SiteLink>
          ),
        })}
      </p>
      <p className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm">
        {t.rich("danger", {
          email: operator.safetyEmail,
          strong: (chunks) => <strong>{chunks}</strong>,
          mail: (chunks) => (
            <a
              href={`mailto:${operator.safetyEmail}`}
              className="font-medium underline"
            >
              {chunks}
            </a>
          ),
        })}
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
