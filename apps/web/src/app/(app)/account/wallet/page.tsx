import type { Metadata } from "next";
import Link from "next/link";
import {
  AccountHeading,
  Panel,
  ComingSoon,
  PlanPill,
  actionClass,
} from "@/components/account/ui";
import {
  ManageBilling,
  PurchaseNews,
  PurchaseOptions,
} from "@/components/account/purchase";
import { getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { catalog, formatPrice, type CatalogItem } from "@/modules/billing";
import { getPrices, getPurchase } from "@/modules/billing/server";
import { Ledger } from "./ledger";

export const metadata: Metadata = { title: "Wallet · Swapyx" };

const packs: CatalogItem[] = ["points_500", "points_1200", "points_3000"];

export default async function WalletPage({
  searchParams,
}: PageProps<"/account/wallet">) {
  const { id } = await requireMember("/account/wallet");
  const { checkout } = await searchParams;
  // First, so that points just bought are in the balance below.
  const purchase =
    typeof checkout === "string" ? await getPurchase(id, checkout) : null;
  const [wallet, prices] = await Promise.all([getWallet(id), getPrices()]);
  const { available, held } = wallet.points;
  const total = available + held;

  return (
    <>
      <AccountHeading
        title="Wallet"
        description="Points you earn by hosting, and your payments."
      />

      {typeof checkout === "string" && (
        <PurchaseNews
          status={purchase?.status}
          paid="Payment received. Thank you! Your invoice is under Cards and invoices."
        />
      )}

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
        description="Hosting is the main way to earn. Short of a few points before a trip? Top up."
        action={prices ? undefined : <ComingSoon />}
      >
        {prices && (
          <PurchaseOptions
            agreement="Add the points right away. I can still withdraw within 14 days and get money back for points I haven't used, but not for points spent on a stay."
            options={packs.map((item) => ({
              item,
              title: catalog[item].points.toLocaleString("en"),
              note: "points",
              button: `Buy for ${formatPrice(prices[item].amount, prices[item].currency)}`,
            }))}
          />
        )}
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
        action={prices ? undefined : <ComingSoon />}
      >
        <p className="text-sm text-muted-foreground">
          Cards are stored by Stripe, never on Swapyx servers.
        </p>
        {prices && wallet.hasPaid && (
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
