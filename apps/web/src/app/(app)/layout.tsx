import { AppHeader } from "@/components/app/app-header";
import { MobileTabBar } from "@/components/app/app-nav";
import { SiteFooter } from "@/components/legal/site-footer";
import { swaps } from "@/modules/listings";

export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const waiting = swaps.filter(
    (swap) => swap.direction === "incoming" && swap.status === "requested",
  ).length;

  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <AppHeader />
      {children}
      <SiteFooter className="mt-16" />
      <MobileTabBar badge={waiting} />
    </div>
  );
}
