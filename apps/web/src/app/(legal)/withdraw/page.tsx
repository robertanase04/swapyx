import { withdrawableContracts, type Contract } from "@swapyx/billing";
import { getLocale, getTranslations } from "next-intl/server";
import { pageMetadata } from "@/i18n/page-metadata";
import { SiteLink } from "@/i18n/site-link";
import { datesIn } from "@/lib/dates";
import { getMember } from "@/modules/auth/server";
import { formatPrice } from "@/modules/billing";
import { getBilling } from "@/modules/billing/server";
import { WithdrawForm, type Purchase } from "./withdraw-form";

export async function generateMetadata() {
  const t = await getTranslations("withdraw");
  return pageMetadata("/withdraw", {
    title: `${t("link")} · Swapyx`,
    description: t("intro"),
  });
}

/** Without Stripe the member can still describe the purchase. */
async function findContracts(userId: string): Promise<Contract[]> {
  const billing = getBilling();
  if (!billing) return [];
  try {
    return await withdrawableContracts(billing, userId);
  } catch (error) {
    console.error("Could not list purchases to withdraw from", error);
    return [];
  }
}

/** The withdrawal function of OUG 34/2014, art. 11^1. Needs no account. */
export default async function WithdrawPage() {
  const member = await getMember();
  const contracts = member ? await findContracts(member.id) : [];
  const t = await getTranslations("withdraw");
  const locale = await getLocale();
  const dates = datesIn(locale);

  const purchases = contracts.map((contract): Purchase => {
    const price = (cents: number) =>
      formatPrice(cents, contract.currency, locale);
    const { stay, item } = contract;
    const refund = price(contract.refund);
    return {
      id: contract.checkoutId,
      title:
        item === "booking"
          ? t("booking", {
              city: stay!.city,
              dates: dates.stay(stay!.checkIn, stay!.checkOut),
            })
          : t(item),
      bought: t("bought", { date: dates.date(contract.orderedAt) }),
      until: contract.lastDay
        ? t("until", { date: dates.date(contract.lastDay) })
        : t("unpaid"),
      isPlan: item !== "booking",
      effects: stay
        ? [t("effectStay", { refund }), t("refundHow")]
        : contract.paid === 0
          ? [t("effectUnpaid")]
          : [
              contract.refund === contract.paid
                ? t("effectProFull", { refund })
                : t("effectPro", { refund, paid: price(contract.paid) }),
              t("effectBonus"),
              t("refundHow"),
            ],
    };
  });

  const link = (href: string) =>
    function TextLink(chunks: React.ReactNode) {
      return (
        <SiteLink
          href={href}
          className="font-medium text-primary underline-offset-2 hover:underline"
        >
          {chunks}
        </SiteLink>
      );
    };

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
        {t("link")}
      </h1>
      <p className="mt-3 text-muted-foreground">{t("intro")}</p>
      {!member && (
        <p className="mt-4 rounded-xl bg-primary-soft px-4 py-3 text-sm">
          {t.rich("signIn", { link: link("/sign-in?next=/withdraw") })}
        </p>
      )}
      <div className="mt-8">
        <WithdrawForm
          signedIn={member !== null}
          purchases={purchases}
          name={member?.name ?? ""}
          email={member?.email ?? ""}
        />
      </div>
      <div className="mt-10 space-y-2 text-sm text-muted-foreground">
        {purchases.some(({ isPlan }) => isPlan) && (
          <p>
            {t.rich("cancelInstead", { link: link("/account/membership") })}
          </p>
        )}
        <p>{t.rich("closeAccount", { link: link("/account/privacy") })}</p>
      </div>
    </div>
  );
}
