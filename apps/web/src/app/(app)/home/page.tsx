import { listingSearchSchema } from "@swapyx/validation";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ListingCard } from "@/components/app/listing-card";
import { requireMember } from "@/modules/auth/server";
import { flightMonths, getFlightMatches } from "@/modules/flights/server";
import type { ListingSummary } from "@/modules/search";
import { findListings } from "@/modules/search/server";
import { FlightMatchesSection } from "./flight-matches";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("start");
  return { title: `${t("metaTitle")} · Swapyx` };
}

function HomeRow({ title, homes }: { title: string; homes: ListingSummary[] }) {
  if (!homes.length) return null;
  return (
    <section className="mt-14">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
        {homes.map((home) => (
          <ListingCard key={home.id} listing={home} />
        ))}
      </div>
    </section>
  );
}

/** Where a member lands: trips worth taking, then homes worth a look. */
export default async function StartPage({ searchParams }: PageProps<"/home">) {
  const member = await requireMember("/home");
  const { month: asked, at } = await searchParams;
  const months = flightMonths();
  const month = months.find((option) => option === asked) ?? null;

  const homes = (search: Record<string, string>) =>
    findListings(listingSearchSchema.parse({ limit: "8", ...search }));
  const [t, flights, wantYou, recommended] = await Promise.all([
    getTranslations("start"),
    getFlightMatches(member.id, month, typeof at === "string" ? at : undefined),
    homes({ wantsMyCity: "1", limit: "4" }),
    homes({}),
  ]);
  const seen = new Set(wantYou.items.map((home) => home.id));
  // Nothing found is nothing shown, unless the member just chose the airport
  // or month: then they need the way back.
  const showFlights =
    flights && (flights.matches.length > 0 || flights.picked || month);

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pt-8 pb-16 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl leading-[1.08] font-bold tracking-[-0.025em] sm:text-4xl">
          {t("greeting", { name: member.name.split(" ")[0]! })}
        </h1>
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t("seeAll")} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      {showFlights && (
        <FlightMatchesSection flights={flights} months={months} month={month} />
      )}
      <HomeRow title={t("wantYou")} homes={wantYou.items} />
      <HomeRow
        title={t("recommended")}
        homes={recommended.items
          .filter((home) => !seen.has(home.id))
          .slice(0, 4)}
      />
    </main>
  );
}
