import { AdminNav } from "@/components/admin/admin-nav";
import { getMember } from "@/modules/auth/server";

/** Only the tabs. Each page checks by itself that the member is staff. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const member = await getMember();
  if (!member?.isStaff) return children;
  return (
    <>
      <AdminNav
        tabs={[
          { href: "/admin", label: "Overview" },
          {
            href: "/admin/homes",
            label: "Homes to verify",
            waiting: member.openHomeChecks,
          },
          {
            href: "/admin/calls",
            label: "ID calls",
            waiting: member.openCalls,
          },
          {
            href: "/admin/reports",
            label: "Reports",
            waiting: member.openReports,
          },
          {
            href: "/admin/withdrawals",
            label: "Withdrawals",
            waiting: member.openWithdrawals,
          },
          { href: "/admin/members", label: "Members" },
        ]}
      />
      {children}
    </>
  );
}
