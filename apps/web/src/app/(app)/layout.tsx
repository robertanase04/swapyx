import { AppHeader } from "@/components/app/app-header";
import { HideInMessages, MobileTabBar } from "@/components/app/app-nav";
import { RegionProvider } from "@/components/app/region";
import { SiteFooter } from "@/components/legal/site-footer";
import { getMember } from "@/modules/auth/server";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const member = await getMember();
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <AppHeader member={member} />
      <RegionProvider
        region={{
          units: member?.units ?? "metric",
          timeZone: member?.timeZone ?? null,
        }}
      >
        {children}
      </RegionProvider>
      <HideInMessages>
        <SiteFooter className="mt-16" />
      </HideInMessages>
      <MobileTabBar
        signedIn={member !== null}
        swaps={member?.waiting}
        messages={member?.unread}
      />
    </div>
  );
}
