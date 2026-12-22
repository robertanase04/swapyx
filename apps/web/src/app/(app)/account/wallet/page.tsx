import { Crown } from "lucide-react";
import type { Metadata } from "next";
import {
  AccountHeading,
  Panel,
  ComingSoon,
  Pill,
} from "@/components/account/ui";
import { formatDate } from "@/lib/format";
import { getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import {
  PRO_TRIAL_DAYS,
  catalog,
  formatPrice,
  type CatalogItem,
} from "@/modules/billing";
import { getPrices, getPurchase } from "@/modules/billing/server";
import { Ledger } from "./ledger";
import { ManageBilling, PurchaseOptions } from "./purchase";

export const metadata: Metadata = { title: "Wallet · Swapyx" };

const packs: CatalogItem[] = ["points_500", "points_1200", "points_3000"];

/** What the member sees when Stripe sends them back here. */
const purchaseNews: Record<string, string> = {
  paid: "Payment received. Thank you! Your invoice is under Cards and invoices.",
  processing:
    "Your bank is still confirming the payment. We'll update this page when it does.",
  failed: "The payment didn't go through. You haven't been charged.",
};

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
        description="Points you earn by hosting, your plan, and payments."
      />

      {typeof checkout === "string" && (
        <p
          role="status"
          className="mb-6 rounded-xl bg-primary-soft p-4 text-sm font-medium"
        >
          {purchaseNews[purchase?.status ?? ""] ??
            "We're waiting for the payment to be confirmed. Reload in a minute."}
        </p>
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
        action={
          <Pill tone={wallet.plan.pro ? "brand" : "neutral"}>
            {wallet.plan.pro
              ? wallet.plan.trial
                ? "Pro trial"
                : "Pro"
              : "Free"}
          </Pill>
        }
      >
        {wallet.plan.pro && wallet.plan.until && (
          <p className="mb-4 text-sm text-muted-foreground">
            {wallet.plan.trial
              ? "Your trial ends"
              : wallet.plan.ends
                ? "Ends"
                : "Renews"}{" "}
            on {formatDate(wallet.plan.until)}.
          </p>
        )}
        <div className="rounded-xl bg-gradient-to-br from-ink to-[#24306b] p-5 text-white">
          <p className="inline-flex items-center gap-2 font-display text-xl font-semibold">
            <Crown className="size-5 text-accent" aria-hidden /> Swapyx Pro
          </p>
          <ul className="mt-2 space-y-1 text-sm text-white/80">
            <li>Stays with points, not only direct swaps</li>
            <li>Flexible-date search and city alerts</li>
            <li>Priority in search and a Pro badge</li>
          </ul>
        </div>
        {wallet.plan.pastDue && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            The last payment didn&apos;t go through. Update your card to keep
            Pro.
          </p>
        )}
        {prices && !wallet.plan.pro && (
          <div className="mt-5">
            {!wallet.trialUsed && (
              <p className="mb-4 font-medium">
                The first {PRO_TRIAL_DAYS} days are free. Then it renews at the
                price below until you cancel, which you can do here at any time.
              </p>
            )}
            <PurchaseOptions
              agreement="Start Pro right away. I can still withdraw within 14 days of paying, and then pay only for the days I used."
              options={[
                {
                  item: "pro_monthly",
                  title: formatPrice(
                    prices.pro_monthly.amount,
                    prices.pro_monthly.currency,
                  ),
                  note: "per month",
                  button: wallet.trialUsed ? "Subscribe" : "Try it free",
                },
                {
                  item: "pro_yearly",
                  title: formatPrice(
                    prices.pro_yearly.amount,
                    prices.pro_yearly.currency,
                  ),
                  note: "per year",
                  button: wallet.trialUsed ? "Subscribe" : "Try it free",
                },
              ]}
            />
          </div>
        )}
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
            <ManageBilling>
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
