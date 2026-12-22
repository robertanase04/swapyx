import { AppHeader } from "@/components/app/app-header";
import { MobileTabBar } from "@/components/app/app-nav";
import { SiteFooter } from "@/components/legal/site-footer";
import { getMember } from "@/modules/auth/server";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const member = await getMember();
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <AppHeader member={member} />
      {children}
      <SiteFooter className="mt-16" />
      <MobileTabBar badge={member?.waiting} />
    </div>
  );
}
