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
import { Ledger } from "./ledger";

export const metadata: Metadata = { title: "Wallet · Swapyx" };

const packs = [
  { points: 500, price: "€19" },
  { points: 1200, price: "€39" },
  { points: 3000, price: "€89" },
];

export default async function WalletPage() {
  const member = await requireMember("/account/wallet");
  const wallet = await getWallet(member.id);
  const { available, held } = member.points;
  const total = available + held;

  return (
    <>
      <AccountHeading
        title="Wallet"
        description="Points you earn by hosting, your plan, and payments."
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
        description="Hosting is the main way to earn. Soon you can also top up before a trip; prices aren't final."
        action={<ComingSoon />}
      >
        <ul className="grid gap-3 sm:grid-cols-3">
          {packs.map((pack) => (
            <li key={pack.points} className="rounded-xl border p-4 text-center">
              <p className="font-display text-2xl font-bold tabular-nums">
                {pack.points.toLocaleString("en")}
              </p>
              <p className="text-sm text-muted-foreground">
                points for {pack.price}
              </p>
            </li>
          ))}
        </ul>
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
      </Panel>

      <Panel
        className="mt-6"
        title="Payment methods and invoices"
        action={<ComingSoon />}
      >
        <p className="text-sm text-muted-foreground">
          Cards will be stored by Stripe, never on Swapyx servers.
        </p>
      </Panel>
    </>
  );
}
