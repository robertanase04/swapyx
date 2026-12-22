import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeCover } from "@/components/brand/home-cover";
import { formatDate, formatStay } from "@/lib/format";
import { requireMember } from "@/modules/auth/server";
import { coverFor } from "@/modules/search";
import { getCompletedSwap } from "@/modules/swaps/server";
import { getExchangeReviews } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Write a review · Swapyx" };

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

  return (
    <>
      <Link
        href="/account/history"
        className="mb-5 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden /> History
      </Link>

      <header className="mb-8 flex items-center gap-4">
        <HomeCover
          scene={coverFor(main.listingId, main.photoUrl)}
          className="aspect-[4/3] w-24 shrink-0 rounded-xl sm:w-32"
        />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {formatStay(main.checkIn, main.checkOut)} · {main.nights} nights
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
            {!swap.myStay
              ? `How was hosting ${swap.other.name}?`
              : `How was your stay with ${swap.other.name}?`}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {swap.myStay ? main.city : `Your home in ${main.city}`}
          </p>
        </div>
      </header>

      <ReviewForm
        exchangeId={swap.id}
        other={swap.other}
        rates={state.rates}
        closesOn={formatDate(state.closesAt)}
        theirsWritten={state.theirsWritten}
        alreadySent={state.mine !== null}
      />
    </>
  );
}
