import {
  ArrowLeftRight,
  CalendarRange,
  Coins,
  ExternalLink,
  Plane,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { HomeCover } from "@/components/brand/home-cover";
import { datesIn } from "@/lib/dates";
import type { FlightMatch, FlightMatches } from "@/modules/flights";
import { countryName, coverFor } from "@/modules/search";
import { AirportPicker } from "./airport-picker";
import { MonthPicker } from "./month-picker";

function MatchCard({ match }: { match: FlightMatch }) {
  const t = useTranslations("flights");
  const tListing = useTranslations("listing");
  const format = useFormatter();
  const locale = useLocale();
  const { home } = match;
  const dates = new URLSearchParams({
    checkIn: match.checkIn,
    checkOut: match.checkOut,
  });

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl bg-card shadow-card">
      <div className="group relative">
        <div className="relative overflow-hidden">
          <HomeCover
            scene={coverFor(home.id, home.photoUrl)}
            className="aspect-[16/10] w-full transition duration-500 group-hover:scale-[1.03]"
          />
          {home.wantsViewerCity && (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-ink shadow-card">
              <ArrowLeftRight className="size-3.5" aria-hidden />
              {t("wantsYourCity")}
            </span>
          )}
        </div>
        <div className="px-5 pt-4">
          <h3 className="font-display text-xl leading-tight font-semibold">
            <Link
              href={`/homes/${home.id}?${dates}`}
              className="outline-none after:absolute after:inset-0 after:rounded-t-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              {home.city}
              <span className="font-normal text-muted-foreground">
                , {countryName(home.countryCode, locale)}
              </span>
            </Link>
          </h3>
          <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
            {home.title}
          </p>
          <p className="mt-3 flex items-center gap-1.5 text-sm font-medium">
            <CalendarRange className="size-4 text-primary" aria-hidden />
            {datesIn(locale).stay(match.checkIn, match.checkOut)}
            <span className="font-normal text-muted-foreground">
              · {t("nights", { count: match.nights })}
            </span>
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
            {home.acceptsSwaps && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-semibold">
                <ArrowLeftRight className="size-3.5" aria-hidden />
                {tListing("swap")}
              </span>
            )}
            {home.acceptsPoints && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary">
                <Coins className="size-3.5" aria-hidden />
                {tListing("pointsPerNight", { points: home.pointsPerNight })}
              </span>
            )}
          </div>
        </div>
      </div>
      {match.moreUrl && (
        <Link
          href={match.moreUrl}
          className="mx-5 mt-3 self-start text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t("moreHomes")}
        </Link>
      )}
      {/* Its own block, with its own seller: not a package with the stay. */}
      <a
        href={match.flightUrl}
        target="_blank"
        rel="sponsored noopener"
        className="mt-auto flex items-center justify-between gap-3 px-5 pt-4 pb-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex w-full items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3 transition hover:bg-primary-soft">
          <span>
            <span className="flex items-center gap-1.5 font-semibold tabular-nums">
              <span className="sr-only">{t("flight")} </span>
              {match.from}
              <Plane className="size-3.5 text-primary" aria-hidden />
              {match.to}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("stops", { count: match.stops })}
            </span>
          </span>
          <span className="text-right">
            <span className="flex items-center justify-end gap-1.5 font-semibold tabular-nums">
              {t("from", {
                price: format.number(match.price, {
                  style: "currency",
                  currency: match.currency,
                  maximumFractionDigits: 0,
                }),
              })}
              <ExternalLink className="size-3.5" aria-hidden />
            </span>
            <span className="text-xs text-muted-foreground">
              {t("perPerson")}
            </span>
          </span>
        </span>
      </a>
    </article>
  );
}

/** Homes a member could fly to cheaply, on dates when both work. */
export function FlightMatchesSection({
  flights,
  months,
  month,
}: {
  flights: FlightMatches;
  months: string[];
  month: string | null;
}) {
  const t = useTranslations("flights");
  return (
    <section className="mt-9">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h2 className="text-2xl font-bold tracking-tight">{t("title")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <AirportPicker airports={flights.airports} picked={flights.picked} />
          <MonthPicker months={months} month={month} />
        </div>
      </div>
      {flights.sample && (
        <p className="mt-4 rounded-xl bg-accent-soft px-4 py-2.5 text-sm font-medium">
          {t("sample")}
        </p>
      )}
      {flights.matches.length ? (
        <>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {flights.matches.map((match) => (
              <MatchCard key={match.home.id} match={match} />
            ))}
          </div>
          <p className="mt-4 max-w-[80ch] text-xs leading-relaxed text-muted-foreground">
            {t("note")}
          </p>
        </>
      ) : (
        <p className="mt-5 rounded-2xl bg-card px-5 py-6 text-muted-foreground shadow-card">
          {t("none")}
        </p>
      )}
    </section>
  );
}
