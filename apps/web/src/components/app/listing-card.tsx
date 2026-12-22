"use client";

import {
  ArrowLeftRight,
  BadgeCheck,
  Coins,
  DoorClosed,
  Star,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { HomeCover } from "@/components/brand/home-cover";
import {
  countryName,
  coverFor,
  formatWeeks,
  type ListingSummary,
} from "@/modules/search";
import { SaveButton } from "./save-button";
import { WifiBadge } from "./wifi-badge";

/** A home in search results. `active` when its pin on the map is hovered. */
export function ListingCard({
  listing,
  active = false,
  onHover,
}: {
  listing: ListingSummary;
  active?: boolean;
  onHover?: (id: string | null) => void;
}) {
  const place = listing.neighborhood
    ? listing.neighborhood
    : countryName(listing.countryCode);

  return (
    <article
      className="group relative"
      onMouseEnter={() => onHover?.(listing.id)}
      onMouseLeave={() => onHover?.(null)}
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl bg-muted shadow-card transition duration-300 group-hover:-translate-y-1 group-hover:shadow-lift",
          active && "-translate-y-1 shadow-lift ring-3 ring-primary",
        )}
      >
        <HomeCover
          scene={coverFor(listing.id, listing.photoUrl)}
          className="aspect-[4/3] w-full transition duration-500 group-hover:scale-[1.03]"
        />
        {listing.wantsViewerCity && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-ink shadow-card">
            <ArrowLeftRight className="size-3.5" aria-hidden />
            Wants your city
          </span>
        )}
        <SaveButton
          label={`${listing.city} home`}
          className="absolute top-3 right-3 z-10"
        />
        {listing.distanceKm !== null && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-ink shadow-card">
            {listing.distanceKm < 1
              ? "Under 1 km away"
              : `${Math.round(listing.distanceKm)} km away`}
          </span>
        )}
      </div>

      <div className="mt-3 px-0.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 truncate font-display text-lg leading-tight font-semibold">
            <Link
              href={`/homes/${listing.id}`}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              {listing.city}
              <span className="font-normal text-muted-foreground">
                , {place}
              </span>
            </Link>
          </h3>
          {listing.reviewCount > 0 && listing.ratingAvg !== null ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums">
              <Star className="size-3.5 fill-ink" aria-hidden />
              {listing.ratingAvg.toFixed(2)}
              <span className="font-normal text-muted-foreground">
                ({listing.reviewCount})
              </span>
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold">
              New
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
          {listing.title}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
          Hosted by {listing.host.displayName}
          {listing.host.verified && (
            <BadgeCheck
              className="size-4 text-primary"
              aria-label="ID verified"
            />
          )}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          {listing.wifiMbps !== null && <WifiBadge mbps={listing.wifiMbps} />}
          {listing.hasOfficeWithDoor && (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium">
              <DoorClosed className="size-3.5" aria-hidden />
              Office
            </span>
          )}
          <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">
            {formatWeeks(listing.minNights, listing.maxNights)}
          </span>
          {listing.acceptsPoints && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary">
              <Coins className="size-3.5" aria-hidden />
              {listing.pointsPerNight} pts/night
            </span>
          )}
          {listing.acceptsSwaps && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-semibold">
              <ArrowLeftRight className="size-3.5" aria-hidden />
              Swap
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
