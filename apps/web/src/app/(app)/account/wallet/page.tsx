import type { Metadata } from "next";
import Link from "next/link";
import {
  AccountHeading,
  Panel,
  ComingSoon,
  PlanPill,
  actionClass,
} from "@/components/account/ui";
import { ManageBilling } from "@/components/account/purchase";
import { getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { getBilling } from "@/modules/billing/server";
import { Ledger } from "./ledger";

export const metadata: Metadata = { title: "Wallet · Swapyx" };

export default async function WalletPage() {
  const { id } = await requireMember("/account/wallet");
  const wallet = await getWallet(id);
  const canPay = getBilling() !== null;
  const { available, held } = wallet.points;
  const total = available + held;

  return (
    <>
      <AccountHeading
        title="Wallet"
        description="Points you earn by hosting, and your payments."
      />

      <section className="overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-card">
        <div className="p-6 sm:p-8">
          <p className="text-sm font-semibold text-white/80">Points balance</p>
          <p className="mt-1 font-display text-6xl font-bold tracking-tight tabular-nums">
            {total.toLocaleString("en")}
          </p>
          <div
            className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/15"
            aria-hidden
          >
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${total ? (held / total) * 100 : 0}%` }}
            />
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-white/70">Available</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {available.toLocaleString("en")}
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1.5 text-sm text-white/70">
                <span className="size-2 rounded-full bg-accent" aria-hidden />{" "}
                Set aside
              </dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {held.toLocaleString("en")}
              </dd>
              <dd className="text-xs text-white/70">
                {wallet.holds.map((hold) => hold.label).join("; ")}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-white/70">Expiring in 90 days</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {wallet.expiringSoon}
              </dd>
            </div>
          </dl>
        </div>
        <p className="bg-white/[0.08] px-6 py-3 text-sm text-white/85 sm:px-8">
          You earn points for every night you host. Points set aside for a stay
          move to your host on check-in day.
        </p>
      </section>

      <Panel className="mt-6" title="Activity">
        <Ledger entries={wallet.ledger} />
      </Panel>

      <Panel
        className="mt-6"
        title="Get more points"
        description={
          canPay
            ? "Hosting is the main way to earn. Short for a stay? Ask for it anyway: if the host says yes, you can buy just the points you're missing."
            : "You earn points by hosting."
        }
      >
        <Link href="/explore" className={actionClass()}>
          Explore homes
        </Link>
      </Panel>

      <Panel
        className="mt-6"
        title="Your plan"
        description={
          wallet.plan.pro
            ? "See when it renews, or cancel it."
            : "See what Swapyx Pro adds."
        }
        action={<PlanPill plan={wallet.plan} />}
      >
        <Link href="/account/membership" className={actionClass()}>
          Open membership
        </Link>
      </Panel>

      <Panel
        className="mt-6"
        title="Cards and invoices"
        action={canPay ? undefined : <ComingSoon />}
      >
        <p className="text-sm text-muted-foreground">
          Cards are stored by Stripe, never on Swapyx servers.
        </p>
        {canPay && wallet.hasPaid && (
          <div className="mt-4">
            <ManageBilling from="wallet">
              {wallet.plan.pro
                ? "Manage plan, cards and invoices"
                : "Manage cards and invoices"}
            </ManageBilling>
          </div>
        )}
      </Panel>
    </>
  );
}
