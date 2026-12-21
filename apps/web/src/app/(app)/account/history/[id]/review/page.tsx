import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeCover } from "@/components/brand/home-cover";
import { history } from "@/modules/account";
import { getListing } from "@/modules/listings";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Write a review · Swapyx" };

export default async function ReviewPage({
  params,
}: PageProps<"/account/history/[id]/review">) {
  const { id } = await params;
  const item = history.find((h) => h.id === id);
  if (!item || item.reviewGiven || !item.reviewWindow) notFound();
  const cover = getListing(item.coverId)!.cover;

  // Who stayed where decides the questions: a guest rates the home, a host
  // rates the guest, and in a swap of homes each member does both.
  const rates = {
    home: item.kind === "reciprocal" || item.role === "guest",
    guest: item.kind === "reciprocal" || item.role === "host",
  };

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
          scene={cover}
          className="aspect-[4/3] w-24 shrink-0 rounded-xl sm:w-32"
        />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {item.dates} · {item.nights} nights
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
            {item.role === "host"
              ? `How was hosting ${item.other.name}?`
              : `How was your stay with ${item.other.name}?`}
          </h1>
          <p className="mt-1 text-muted-foreground">{item.place}</p>
        </div>
      </header>

      <ReviewForm
        other={item.other}
        rates={rates}
        closesOn={item.reviewWindow.closesOn}
        theirsWritten={item.reviewWindow.theirsWritten}
      />
    </>
  );
}
