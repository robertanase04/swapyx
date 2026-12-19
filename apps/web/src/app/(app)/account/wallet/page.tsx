import { CreditCard, Crown, Lock, Plus, Receipt } from "lucide-react";
import type { Metadata } from "next";
import {
  AccountHeading,
  Panel,
  Pill,
  actionClass,
} from "@/components/account/ui";
import { wallet } from "@/modules/account";
import { Ledger } from "./ledger";

export const metadata: Metadata = { title: "Wallet · Swapyx" };

export default function WalletPage() {
  const held = wallet.held.reduce((sum, hold) => sum + hold.amount, 0);
  const available = wallet.total - held;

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
            {wallet.total.toLocaleString("en")}
          </p>
          <div
            className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/15"
            aria-hidden
          >
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${(held / wallet.total) * 100}%` }}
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
                {wallet.held.map((hold) => hold.label).join(", ")}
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
          You earn 50 points for every night you host. Points set aside for a
          stay move to your host on check-in day.
        </p>
      </section>

      <Panel className="mt-6" title="Activity">
        <Ledger entries={wallet.ledger} />
      </Panel>

      <Panel
        className="mt-6"
        title="Get more points"
        description="Hosting is the main way to earn. Short of a few points before a trip? Top up."
        action={<Pill tone="warn">Prices not final</Pill>}
      >
        <ul className="grid gap-3 sm:grid-cols-3">
          {wallet.packs.map((pack) => (
            <li
              key={pack.points}
              className="relative rounded-xl border p-4 text-center has-[[data-note]]:border-primary"
            >
              {"note" in pack && pack.note && (
                <span
                  data-note
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white"
                >
                  {pack.note}
                </span>
              )}
              <p className="font-display text-2xl font-bold tabular-nums">
                {pack.points.toLocaleString("en")}
              </p>
              <p className="text-sm text-muted-foreground">points</p>
              <button
                type="button"
                className={actionClass("outline", "mt-3 w-full")}
              >
                {pack.price}
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        className="mt-6"
        title="Your plan"
        action={<Pill tone="neutral">{wallet.plan.name}</Pill>}
      >
        <div className="grid gap-4 rounded-xl bg-gradient-to-br from-ink to-[#24306b] p-5 text-white sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <p className="inline-flex items-center gap-2 font-display text-xl font-semibold">
              <Crown className="size-5 text-accent" aria-hidden /> Swapyx Pro
            </p>
            <ul className="mt-2 space-y-1 text-sm text-white/80">
              <li>Stays with points, not only direct swaps</li>
              <li>Flexible-date search and city alerts</li>
              <li>Priority in search and a Pro badge</li>
            </ul>
          </div>
          <button
            type="button"
            className="rounded-xl bg-accent px-5 py-3 font-semibold text-ink transition hover:bg-accent/90"
          >
            Try Pro free for 30 days
          </button>
        </div>
      </Panel>

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <Panel title="Payment methods">
          {wallet.cards.length === 0 && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CreditCard className="size-4" aria-hidden /> No cards saved
            </p>
          )}
          <button type="button" className={actionClass("outline", "mt-4")}>
            <Plus className="size-4" aria-hidden /> Add a card
          </button>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
            Cards are stored by Stripe, never on Swapyx servers.
          </p>
        </Panel>
        <Panel title="Invoices">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Receipt className="size-4" aria-hidden /> Nothing to show yet.
            Invoices for your plan and point top-ups land here.
          </p>
        </Panel>
      </div>
    </>
  );
}
