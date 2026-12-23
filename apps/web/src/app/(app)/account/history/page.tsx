import type { Metadata } from "next";
import { AccountHeading } from "@/components/account/ui";
import { formatDate, formatStay } from "@/lib/format";
import { getReviewStates } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { coverFor } from "@/modules/search";
import { listCompletedSwaps } from "@/modules/swaps/server";
import { reviewsCloseAt } from "@swapyx/core";
import { HistoryList, type HistoryItem } from "./history-list";

export const metadata: Metadata = { title: "History · Swapyx" };

export default async function HistoryPage() {
  const member = await requireMember("/account/history");
  const swaps = await listCompletedSwaps(member.id);
  const reviews = await getReviewStates(
    member.id,
    swaps.map((swap) => swap.id),
  );
  const now = new Date();

  const items = swaps.flatMap((swap): HistoryItem[] => {
    const { myStay, theirStay, other } = swap;
    const main = myStay ?? theirStay;
    if (!main || !swap.completedAt) return [];
    const review = reviews.get(swap.id);
    const closesAt = reviewsCloseAt(new Date(swap.completedAt));
    return [
      {
        id: swap.id,
        role: myStay && theirStay ? "both" : myStay ? "guest" : "host",
        title:
          myStay && theirStay
            ? `Swapped homes with ${other.name}`
            : myStay
              ? `Stayed with ${other.name}`
              : `Hosted ${other.name}`,
        lines: [
          myStay &&
            `${myStay.city}, ${formatStay(myStay.checkIn, myStay.checkOut)} · ${myStay.nights} nights`,
          theirStay &&
            `${other.name} at your home in ${theirStay.city}, ${formatStay(theirStay.checkIn, theirStay.checkOut)} · ${theirStay.nights} nights`,
        ].filter((line): line is string => Boolean(line)),
        points:
          swap.pointsTotal > 0
            ? swap.paying
              ? -swap.pointsTotal
              : swap.pointsTotal
            : null,
        year: Number(main.checkOut.slice(0, 4)),
        cover: coverFor(main.listingId, main.photoUrl),
        otherName: other.name,
        received: review?.received ?? null,
        canReview: !review?.mine && now < closesAt,
        theirsWritten: review?.theirsWritten ?? false,
        closesOn: formatDate(closesAt),
      },
    ];
  });

  const nights = (stays: (typeof swaps)[number]["myStay"][]) =>
    stays.reduce((sum, stay) => sum + (stay?.nights ?? 0), 0);

  return (
    <>
      <AccountHeading
        title="History"
        description="Every finished swap and stay, as a guest and as a host."
      />
      <dl className="mb-6 grid grid-cols-3 gap-3">
        {[
          { label: "Swaps", value: swaps.length },
          {
            label: "Nights hosted",
            value: nights(swaps.map((s) => s.theirStay)),
          },
          { label: "Nights away", value: nights(swaps.map((s) => s.myStay)) },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-card p-4 shadow-card">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
      {items.length > 0 ? (
        <HistoryList items={items} />
      ) : (
        <p className="rounded-2xl border border-dashed bg-card px-5 py-10 text-center text-muted-foreground">
          Your first finished stay will show up here.
        </p>
      )}
    </>
  );
}
