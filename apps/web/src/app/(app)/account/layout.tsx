import { AccountSidebar } from "@/components/account/account-nav";

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 pt-8 pb-16 sm:px-8 md:grid-cols-[240px_1fr] lg:grid-cols-[260px_1fr] lg:gap-14 lg:pt-12">
      <AccountSidebar />
      <main className="max-w-3xl min-w-0">{children}</main>
    </div>
  );
}
