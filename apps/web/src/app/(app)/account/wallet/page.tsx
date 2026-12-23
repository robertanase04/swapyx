import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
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

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("wallet")} · Swapyx` };
}

export default async function WalletPage() {
  const { id } = await requireMember("/account/wallet");
  const wallet = await getWallet(id);
  const t = await getTranslations("wallet");
  const plan = await getTranslations("membership");
  const withdraw = await getTranslations("withdraw");
  const sections = await getTranslations("account");
  const format = await getFormatter();
  const canPay = getBilling() !== null;
  const { available, held } = wallet.points;
  const total = available + held;

  return (
    <>
      <AccountHeading title={sections("wallet")} description={t("intro")} />

      <section className="overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-card">
        <div className="p-6 sm:p-8">
          <p className="text-sm font-semibold text-white/80">{t("balance")}</p>
          <p className="mt-1 font-display text-6xl font-bold tracking-tight tabular-nums">
            {format.number(total)}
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
              <dt className="text-sm text-white/70">{t("available")}</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {format.number(available)}
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1.5 text-sm text-white/70">
                <span className="size-2 rounded-full bg-accent" aria-hidden />{" "}
                {t("held")}
              </dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {format.number(held)}
              </dd>
              <dd className="text-xs text-white/70">
                {wallet.holds.map((hold) => hold.label).join("; ")}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-white/70">{t("expiring")}</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {format.number(wallet.expiringSoon)}
              </dd>
            </div>
          </dl>
        </div>
        <p className="bg-white/[0.08] px-6 py-3 text-sm text-white/85 sm:px-8">
          {t("note")}
        </p>
      </section>

      <Panel className="mt-6" title={t("activity")}>
        <Ledger entries={wallet.ledger} />
      </Panel>

      <Panel
        className="mt-6"
        title={t("more")}
        description={t(canPay ? "moreBuy" : "moreEarn")}
      >
        <Link href="/explore" className={actionClass()}>
          {t("explore")}
        </Link>
      </Panel>

      <Panel
        className="mt-6"
        title={plan("plan")}
        description={t(wallet.plan.pro ? "planPro" : "planFree")}
        action={<PlanPill plan={wallet.plan} />}
      >
        <Link href="/account/membership" className={actionClass()}>
          {t("openMembership")}
        </Link>
      </Panel>

      <Panel
        className="mt-6"
        title={t("cards")}
        action={canPay ? undefined : <ComingSoon />}
      >
        <p className="text-sm text-muted-foreground">{t("stripe")}</p>
        {canPay && wallet.hasPaid && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <ManageBilling from="wallet">
              {wallet.plan.pro ? t("manageAll") : plan("manageCards")}
            </ManageBilling>
            <Link
              href="/withdraw"
              className="text-sm font-medium text-primary hover:underline"
            >
              {withdraw("link")}
            </Link>
          </div>
        )}
      </Panel>
    </>
  );
}
