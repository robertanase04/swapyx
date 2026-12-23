import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeCover } from "@/components/brand/home-cover";
import { datesIn } from "@/lib/dates";
import { requireMember } from "@/modules/auth/server";
import { coverFor } from "@/modules/search";
import { getCompletedSwap } from "@/modules/swaps/server";
import { getExchangeReviews } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { ReviewForm } from "./review-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("review");
  return { title: `${t("metaTitle")} · Swapyx` };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function ReviewPage({
  params,
}: PageProps<"/account/history/[id]/review">) {
  const { id } = await params;
  const member = await requireMember(`/account/history/${id}/review`);
  const swap = UUID.test(id) ? await getCompletedSwap(member.id, id) : null;
  const main = swap?.myStay ?? swap?.theirStay;
  if (!swap || !main) notFound();
  const state = await getExchangeReviews(getDb(), {
    exchangeId: swap.id,
    viewerId: member.id,
  });
  if (!state.closesAt || (!state.canWrite && !state.mine)) notFound();

  const t = await getTranslations("review");
  const sections = await getTranslations("account");
  const dates = datesIn(await getLocale());

  return (
    <>
      <Link
        href="/account/history"
        className="mb-5 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden /> {sections("history")}
      </Link>

      <header className="mb-8 flex items-center gap-4">
        <HomeCover
          scene={coverFor(main.listingId, main.photoUrl)}
          className="aspect-[4/3] w-24 shrink-0 rounded-xl sm:w-32"
        />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {t("when", {
              dates: dates.stay(main.checkIn, main.checkOut),
              nights: main.nights,
            })}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
            {t(swap.myStay ? "titleGuest" : "titleHost", {
              name: swap.other.name,
            })}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {swap.myStay ? main.city : t("yourHome", { city: main.city })}
          </p>
        </div>
      </header>

      <ReviewForm
        exchangeId={swap.id}
        other={swap.other}
        rates={state.rates}
        closesOn={dates.date(state.closesAt)}
        theirsWritten={state.theirsWritten}
        alreadySent={state.mine !== null}
      />
    </>
  );
}
