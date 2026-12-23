"use client";

import {
  ArrowLeftRight,
  BadgeCheck,
  Coins,
  DoorClosed,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { cn } from "cn";
import { HomeCover } from "@/components/brand/home-cover";
import { formatDistance } from "@/lib/units";
import {
  countryName,
  coverFor,
  RATING,
  type ListingSummary,
} from "@/modules/search";
import { useRegion } from "./region";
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
  const t = useTranslations("listing");
  const tExplore = useTranslations("explore");
  const format = useFormatter();
  const locale = useLocale();
  const { units } = useRegion();
  const away =
    listing.distanceKm === null
      ? null
      : formatDistance(listing.distanceKm, units, format);
  const weeks = (nights: number) => Math.max(1, Math.round(nights / 7));
  const min = weeks(listing.minNights);
  const place = listing.neighborhood
    ? listing.neighborhood
    : countryName(listing.countryCode, locale);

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
            {tExplore("wantsYourCity")}
          </span>
        )}
        <SaveButton
          label={t("homeIn", { city: listing.city })}
          className="absolute top-3 right-3 z-10"
        />
        {away && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-ink shadow-card">
            {t(away.under ? "distanceUnder" : "distance", {
              distance: away.text,
            })}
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
              {format.number(listing.ratingAvg, RATING)}
              <span className="font-normal text-muted-foreground">
                ({listing.reviewCount})
              </span>
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold">
              {t("new")}
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
          {listing.title}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
          {t("hostedBy", { name: listing.host.displayName })}
          {listing.host.verified && (
            <BadgeCheck
              className="size-4 text-primary"
              aria-label={t("idVerified")}
            />
          )}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          {listing.homeVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 font-medium text-success">
              <ShieldCheck className="size-3.5" aria-hidden />
              {t("homeVerified")}
            </span>
          )}
          {listing.wifiMbps !== null && <WifiBadge mbps={listing.wifiMbps} />}
          {listing.hasOfficeWithDoor && (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium">
              <DoorClosed className="size-3.5" aria-hidden />
              {t("office")}
            </span>
          )}
          <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">
            {listing.maxNights >= 180
              ? t("weeksFrom", { min })
              : t("weeksRange", { min, max: weeks(listing.maxNights) })}
          </span>
          {listing.acceptsPoints && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary">
              <Coins className="size-3.5" aria-hidden />
              {t("pointsPerNight", { points: listing.pointsPerNight })}
            </span>
          )}
          {listing.acceptsSwaps && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-semibold">
              <ArrowLeftRight className="size-3.5" aria-hidden />
              {t("swap")}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
