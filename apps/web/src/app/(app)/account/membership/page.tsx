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
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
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
import { datesIn } from "@/lib/dates";
import { getWallet } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { PRO_TRIAL_DAYS, formatPrice } from "@/modules/billing";
import {
  getFirstPayment,
  getPrices,
  getPurchase,
  membershipIsRequired,
} from "@/modules/billing/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("membership")} · Swapyx` };
}

const benefits = ["benefitPoints", "benefitSearch", "benefitBadge"] as const;
const required = ["requiredPublish", "requiredConfirm"] as const;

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
  const dates = datesIn(locale);
  const format = await getFormatter();
  const t = await getTranslations("membership");
  const sections = await getTranslations("account");
  const withdraw = await getTranslations("withdraw");
  const isRequired = membershipIsRequired();
  const [firstPayment, foundingOffer] = await Promise.all([
    plan.pro && plan.trial && isRequired ? getFirstPayment(id) : null,
    isRequired ? hasFoundingOffer(getDb(), id) : false,
  ]);

  return (
    <>
      <AccountHeading title={sections("membership")} description={t("intro")} />

      {typeof checkout === "string" && (
        <PurchaseNews status={purchase?.status} paid={t("paid")} />
      )}

      <Panel title={t("plan")} action={<PlanPill plan={plan} />}>
        <p className="text-muted-foreground">
          {!plan.pro
            ? plan.freeUntil
              ? t("founding", {
                  date: dates.date(plan.freeUntil),
                  homes: FOUNDING_HOMES,
                })
              : t("free")
            : plan.until
              ? t(plan.ends ? "ends" : plan.trial ? "trialEnds" : "renews", {
                  date: dates.date(plan.until),
                })
              : t("onPro")}
        </p>
        {isRequired && (plan.pro ? plan.ends : plan.freeUntil) && (
          <p className="mt-2 text-muted-foreground">{t("afterwards")}</p>
        )}
        {plan.pastDue && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {t("pastDue")}
          </p>
        )}
        {firstPayment && (
          <div className="mt-4 rounded-xl bg-accent-soft p-4">
            <p className="mb-3 text-sm font-medium">{t("payFirst")}</p>
            <PayFirst {...firstPayment} />
          </div>
        )}
        {foundingOffer && (
          <p className="mt-4 rounded-xl bg-accent-soft p-4 text-sm font-medium">
            {t("foundingOffer", {
              homes: FOUNDING_HOMES,
              months: FOUNDING_MONTHS,
            })}
          </p>
        )}
        {prices && hasPaid && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <ManageBilling from="membership">
              {t(plan.pro ? "manage" : "manageCards")}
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
                {t(benefit)}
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
                    ? t("renewsUntil")
                    : t("trialThen", { days: PRO_TRIAL_DAYS })}
                </p>
                <p className="mb-4 text-sm text-muted-foreground">
                  {t("bonus", {
                    points: format.number(BONUS_POINTS),
                    months: BONUS_MONTHS,
                  })}
                </p>
                <PurchaseOptions
                  agreement={t("agreement")}
                  options={(["pro_monthly", "pro_yearly"] as const).map(
                    (item) => ({
                      item,
                      title: formatPrice(
                        prices[item].amount,
                        prices[item].currency,
                        locale,
                      ),
                      note: t(item === "pro_monthly" ? "perMonth" : "perYear"),
                      button: t(trialUsed ? "subscribe" : "tryFree"),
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
