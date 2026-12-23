import {
  openWithdrawals,
  withdrawableContracts,
  type Contract,
} from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/account/ui";
import { datesIn } from "@/lib/dates";
import { requireStaff } from "@/modules/auth/server";
import { formatPrice } from "@/modules/billing";
import { getBilling } from "@/modules/billing/server";
import { Handle } from "./handle";

// Only our team opens this page: it stays in English.
const dates = datesIn("en");

export const metadata: Metadata = { title: "Withdrawals · Swapyx" };

const DAY_MS = 86_400_000;

const titleOf = ({ item, stay }: Contract) =>
  stay
    ? `Points for a stay in ${stay.city}, ${dates.stay(stay.checkIn, stay.checkOut)}`
    : `Swapyx Pro, ${item === "pro_yearly" ? "yearly" : "monthly"}`;

/** Withdrawals from a purchase that members sent in their own words. */
export default async function WithdrawalsPage() {
  await requireStaff("/admin/withdrawals");
  const billing = getBilling();
  const open = await Promise.all(
    (await openWithdrawals(getDb())).map(async (withdrawal) => {
      const { member, submittedAt } = withdrawal;
      let contracts: Contract[] | null = [];
      if (member && billing) {
        contracts = await withdrawableContracts(
          billing,
          member.id,
          submittedAt,
        ).catch((error) => {
          console.error("Could not list purchases to withdraw from", error);
          return null;
        });
      }
      return { ...withdrawal, contracts };
    }),
  );

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
        Withdrawals
      </h1>
      <p className="mt-2 max-w-[62ch] text-muted-foreground">
        Members who withdrew from a purchase in their own words. The money has
        to go back within 14 days. Those who picked the purchase themselves are
        handled without you.
      </p>
      <p className="mt-2 text-sm">
        <Link
          href="/admin/reports"
          className="font-medium text-primary hover:underline"
        >
          Reports
        </Link>
      </p>
      {open.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed bg-card px-5 py-12 text-center text-muted-foreground">
          Nothing waits for you.
        </p>
      )}
      <div className="mt-6 space-y-6">
        {open.map((one) => (
          <Panel
            key={one.id}
            title={one.name}
            description={`Sent ${dates.ago(one.submittedAt)}. Money back by ${dates.date(new Date(one.submittedAt.getTime() + 14 * DAY_MS))}.`}
          >
            <blockquote className="rounded-xl bg-secondary px-4 py-3 break-words whitespace-pre-wrap">
              {one.details}
            </blockquote>
            <p className="mt-3 text-sm">
              <a
                href={`mailto:${one.email}`}
                className="font-medium text-primary hover:underline"
              >
                {one.email}
              </a>
              {". "}
              {!one.member
                ? "No account has this address."
                : one.member.signedIn
                  ? "Sent while signed in."
                  : "An account has this address, but they weren't signed in: anyone can type it. Write to them first if you aren't sure."}
            </p>
            {one.contracts === null && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                Stripe didn&apos;t answer, so their purchases are missing here.
                Reload in a minute.
              </p>
            )}
            <Handle
              withdrawalId={one.id}
              purchases={(one.contracts ?? []).map((contract) => ({
                id: contract.checkoutId,
                title: titleOf(contract),
                note: `Bought on ${dates.date(contract.orderedAt)}. Returns ${formatPrice(contract.refund, contract.currency, "en")} of ${formatPrice(contract.paid, contract.currency, "en")}${contract.stay ? " and cancels the stay" : " and ends Pro"}.`,
              }))}
            />
          </Panel>
        ))}
      </div>
    </main>
  );
}
