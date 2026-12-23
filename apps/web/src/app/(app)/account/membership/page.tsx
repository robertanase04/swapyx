import {
  BONUS_MONTHS,
  BONUS_POINTS,
  FOUNDING_HOMES,
  FOUNDING_MONTHS,
  hasFoundingOffer,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { Check, Crown } from "lucide-react";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import {
  ManageBilling,
  PayFirst,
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
import {
  getFirstPayment,
  getPrices,
  getPurchase,
  membershipIsRequired,
} from "@/modules/billing/server";

export const metadata: Metadata = { title: "Membership · Swapyx" };

const benefits = [
  "Stays with points, not only direct swaps",
  "Flexible-date search and city alerts",
  "Priority in search and a Pro badge",
];

const required = [
  "Publish your home and ask for stays, also during the trial",
  "Confirm swaps and stays, once you've paid",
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
  const locale = await getLocale();
  const isRequired = membershipIsRequired();
  const [firstPayment, foundingOffer] = await Promise.all([
    plan.pro && plan.trial && isRequired ? getFirstPayment(id) : null,
    isRequired ? hasFoundingOffer(getDb(), id) : false,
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
            ? plan.freeUntil
              ? `You have everything in Pro for free until ${formatDate(plan.freeUntil)}, because your home was one of the first ${FOUNDING_HOMES}. Nothing renews by itself.`
              : "You're on the free plan."
            : plan.until
              ? `${plan.ends ? "Pro ends" : plan.trial ? "Your trial ends" : "Pro renews"} on ${formatDate(plan.until)}.`
              : "You're on Pro."}
        </p>
        {isRequired && (plan.pro ? plan.ends : plan.freeUntil) && (
          <p className="mt-2 text-muted-foreground">
            After that your public homes are hidden until you have a membership
            again. Confirmed swaps go ahead.
          </p>
        )}
        {plan.pastDue && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            The last payment didn&apos;t go through. Update your card to keep
            Pro.
          </p>
        )}
        {firstPayment && (
          <div className="mt-4 rounded-xl bg-accent-soft p-4">
            <p className="mb-3 text-sm font-medium">
              Confirming takes your first payment. You don&apos;t have to wait
              for the trial to end.
            </p>
            <PayFirst {...firstPayment} />
          </div>
        )}
        {foundingOffer && (
          <p className="mt-4 rounded-xl bg-accent-soft p-4 text-sm font-medium">
            The first {FOUNDING_HOMES} homes get {FOUNDING_MONTHS} months of
            membership for free. Publish yours before you subscribe: no card
            needed.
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
            {(isRequired ? required : benefits).map((benefit) => (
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
                        locale,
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
