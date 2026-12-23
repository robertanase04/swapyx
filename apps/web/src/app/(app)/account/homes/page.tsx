import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountHeading } from "@/components/account/ui";
import { AddHome, HomePanel } from "@/components/hosting/home-panel";
import { getOwnHomes } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("homes")} · Swapyx` };
}

export default async function HomesPage() {
  const member = await requireMember("/account/homes");
  const t = await getTranslations("homePanel");
  const sections = await getTranslations("account");
  const homes = await getOwnHomes(member.id);
  return (
    <>
      <AccountHeading title={sections("homes")} description={t("intro")} />
      <div className="space-y-6">
        {homes.map((home) => (
          <HomePanel key={home.id} home={home} />
        ))}
        <AddHome first={homes.length === 0} />
      </div>
    </>
  );
}
