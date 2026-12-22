import { BONUS_MONTHS, BONUS_POINTS } from "@swapyx/core";
import { Check, Crown } from "lucide-react";
import type { Metadata } from "next";
import {
  ManageBilling,
  PurchaseNews,
  PurchaseOptions,
} from "@/components/account/purchase";
import {
  AccountHeading,
  ComingSoon,
  Panel,
  PlanPill,
} from "@/components/account/ui";
import { formatDate } from "@/lib/format";
import { getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { PRO_TRIAL_DAYS, formatPrice } from "@/modules/billing";
import { getPrices, getPurchase } from "@/modules/billing/server";

export const metadata: Metadata = { title: "Membership · Swapyx" };

const benefits = [
  "Stays with points, not only direct swaps",
  "Flexible-date search and city alerts",
  "Priority in search and a Pro badge",
];

export default async function MembershipPage({
  searchParams,
}: PageProps<"/account/membership">) {
  const { id } = await requireMember("/account/membership");
  const { checkout } = await searchParams;
  // First, so that a plan just started shows below.
  const purchase =
    typeof checkout === "string" ? await getPurchase(id, checkout) : null;
  const [{ plan, trialUsed, hasPaid }, prices] = await Promise.all([
    getWallet(id),
    getPrices(),
  ]);

  return (
    <>
      <AccountHeading
        title="Membership"
        description="Your plan, and what Swapyx Pro adds."
      />

      {typeof checkout === "string" && (
        <PurchaseNews
          status={purchase?.status}
          paid="Welcome to Swapyx Pro! Your plan is active."
        />
      )}

      <Panel title="Your plan" action={<PlanPill plan={plan} />}>
        <p className="text-muted-foreground">
          {!plan.pro
            ? "You're on the free plan."
            : plan.until
              ? `${plan.ends ? "Pro ends" : plan.trial ? "Your trial ends" : "Pro renews"} on ${formatDate(plan.until)}.`
              : "You're on Pro."}
        </p>
        {plan.pastDue && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            The last payment didn&apos;t go through. Update your card to keep
            Pro.
          </p>
        )}
        {prices && hasPaid && (
          <div className="mt-4">
            <ManageBilling from="membership">
              {plan.pro ? "Manage or cancel plan" : "Manage cards and invoices"}
            </ManageBilling>
          </div>
        )}
      </Panel>

      <section
        aria-labelledby="pro-title"
        className="mt-6 overflow-hidden rounded-2xl bg-card shadow-card"
      >
        <div className="bg-gradient-to-br from-ink to-[#24306b] p-6 text-white sm:p-8">
          <h2
            id="pro-title"
            className="inline-flex items-center gap-2 font-display text-2xl font-semibold"
          >
            <Crown className="size-6 text-accent" aria-hidden /> Swapyx Pro
          </h2>
          <ul className="mt-4 space-y-2 text-white/85">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5">
                <Check
                  className="mt-0.5 size-5 shrink-0 text-accent"
                  aria-hidden
                />
                {benefit}
              </li>
            ))}
          </ul>
        </div>
        {!plan.pro && (
          <div className="p-5 sm:p-6">
            {prices ? (
              <>
                <p className="mb-4 font-medium">
                  {trialUsed
                    ? "Renews at the price below until you cancel, which you can do here at any time."
                    : `The first ${PRO_TRIAL_DAYS} days are free. Then it renews at the price below until you cancel, which you can do here at any time.`}
                </p>
                <p className="mb-4 text-sm text-muted-foreground">
                  Your first payment brings {BONUS_POINTS} points, and the
                  yearly plan {BONUS_POINTS} more, once per member and per card.
                  They last {BONUS_MONTHS} months.
                </p>
                <PurchaseOptions
                  agreement="Start Pro right away. I can still withdraw within 14 days of paying, and then pay only for the days I used."
                  options={(["pro_monthly", "pro_yearly"] as const).map(
                    (item) => ({
                      item,
                      title: formatPrice(
                        prices[item].amount,
                        prices[item].currency,
                      ),
                      note: item === "pro_monthly" ? "per month" : "per year",
                      button: trialUsed ? "Subscribe" : "Try it free",
                    }),
                  )}
                />
              </>
            ) : (
              <ComingSoon />
            )}
          </div>
        )}
      </section>
    </>
  );
}
