import type { Metadata } from "next";
import { AccountHeading } from "@/components/account/ui";
import { AddHome, HomePanel } from "@/components/hosting/home-panel";
import { getOwnHomes } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export const metadata: Metadata = { title: "Your homes · Swapyx" };

export default async function HomesPage() {
  const member = await requireMember("/account/homes");
  const homes = await getOwnHomes(member.id);
  return (
    <>
      <AccountHeading
        title="Your homes"
        description="What others see when they search, and when each home is free."
      />
      <div className="space-y-6">
        {homes.map((home) => (
          <HomePanel key={home.id} home={home} />
        ))}
        <AddHome first={homes.length === 0} />
      </div>
    </>
  );
}
