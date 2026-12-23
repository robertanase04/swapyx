import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { AccountHeading } from "@/components/account/ui";
import { datesIn } from "@/lib/dates";
import { getReviewStates } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { coverFor } from "@/modules/search";
import { listCompletedSwaps } from "@/modules/swaps/server";
import { reviewsCloseAt } from "@swapyx/core";
import { HistoryList, type HistoryItem } from "./history-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("history")} · Swapyx` };
}

export default async function HistoryPage() {
  const member = await requireMember("/account/history");
  const t = await getTranslations("history");
  const sections = await getTranslations("account");
  const format = await getFormatter();
  const dates = datesIn(await getLocale());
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
        title: t(
          myStay && theirStay
            ? "titleBoth"
            : myStay
              ? "titleGuest"
              : "titleHost",
          { name: other.name },
        ),
        lines: [
          myStay &&
            t("myStay", {
              city: myStay.city,
              dates: dates.stay(myStay.checkIn, myStay.checkOut),
              nights: myStay.nights,
            }),
          theirStay &&
            t("theirStay", {
              name: other.name,
              city: theirStay.city,
              dates: dates.stay(theirStay.checkIn, theirStay.checkOut),
              nights: theirStay.nights,
            }),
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
        closesOn: dates.date(closesAt),
      },
    ];
  });

  const nights = (stays: (typeof swaps)[number]["myStay"][]) =>
    stays.reduce((sum, stay) => sum + (stay?.nights ?? 0), 0);

  return (
    <>
      <AccountHeading title={sections("history")} description={t("intro")} />
      <dl className="mb-6 grid grid-cols-3 gap-3">
        {[
          { label: t("swaps"), value: swaps.length },
          {
            label: t("nightsHosted"),
            value: nights(swaps.map((s) => s.theirStay)),
          },
          { label: t("nightsAway"), value: nights(swaps.map((s) => s.myStay)) },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-card p-4 shadow-card">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">
              {format.number(stat.value)}
            </dd>
          </div>
        ))}
      </dl>
      {items.length > 0 ? (
        <HistoryList items={items} />
      ) : (
        <p className="rounded-2xl border border-dashed bg-card px-5 py-10 text-center text-muted-foreground">
          {t("empty")}
        </p>
      )}
    </>
  );
}
