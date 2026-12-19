import { ArrowLeftRight, Coins, Star } from "lucide-react";
import Link from "next/link";
import { HomeCover } from "@/components/brand/home-cover";
import { currentUser, type Listing } from "@/modules/listings";
import { SaveButton } from "./save-button";
import { WifiBadge } from "./wifi-badge";

export function HomeCard({ listing }: { listing: Listing }) {
  const wantsYourCity = listing.wantsToVisit.includes(currentUser.city);

  return (
    <article className="group relative">
      <div className="relative overflow-hidden rounded-2xl bg-muted shadow-card transition duration-300 group-hover:-translate-y-1 group-hover:shadow-lift">
        <HomeCover
          scene={listing.cover}
          className="aspect-[4/3] w-full transition duration-500 group-hover:scale-[1.03]"
        />
        {wantsYourCity && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-ink shadow-card">
            <ArrowLeftRight className="size-3.5" aria-hidden />
            Wants to visit {currentUser.city.split("-")[0]}
          </span>
        )}
        <SaveButton
          label={`${listing.city} home`}
          className="absolute top-3 right-3 z-10"
        />
      </div>

      <div className="mt-3 px-0.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-lg leading-tight font-semibold">
            <Link
              href={`/homes/${listing.id}`}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              {listing.city}
              <span className="font-normal text-muted-foreground">
                , {listing.neighborhood}
              </span>
            </Link>
          </h3>
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums">
            <Star className="size-3.5 fill-ink" aria-hidden />
            {listing.rating.toFixed(2)}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
          {listing.title}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <WifiBadge mbps={listing.wifiMbps} />
          <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">
            {listing.stay.minWeeks}–{listing.stay.maxWeeks} weeks
          </span>
          {listing.swapTypes.includes("points") && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary">
              <Coins className="size-3.5" aria-hidden />
              {listing.pointsPerNight} pts/night
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
