import {
  ArrowLeft,
  ArrowLeftRight,
  BadgeCheck,
  BedDouble,
  Building2,
  Check,
  Clock,
  Coins,
  Flag,
  Languages,
  Laptop,
  MapPin,
  Ruler,
  Share,
  Star,
  Users,
  Wifi,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { PhotoGallery } from "@/components/app/photo-gallery";
import { SaveButton } from "@/components/app/save-button";
import { HomeCover } from "@/components/brand/home-cover";
import { getMember } from "@/modules/auth/server";
import { getBilling, missingMembership } from "@/modules/billing/server";
import { editorPath } from "@/modules/hosting";
import { coverFor } from "@/modules/search";
import { getHomeDetail } from "@/modules/search/server";
import { RequestCard } from "./request-card";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Once per request, for the page and its title. */
const loadHome = cache(async (id: string) =>
  getHomeDetail(id, (await getMember())?.id ?? null),
);

export async function generateMetadata({
  params,
}: PageProps<"/homes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const listing = await loadHome(id);
  return {
    title: listing
      ? `${listing.title || "Your home"} · ${listing.city} · Swapyx`
      : "Home · Swapyx",
  };
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

function Section({
  title,
  children,
  id,
}: {
  title: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="border-t py-8 first:border-t-0 first:pt-0">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function HomePage({ params }: PageProps<"/homes/[id]">) {
  const { id } = await params;
  const [listing, member] = await Promise.all([loadHome(id), getMember()]);
  if (!listing) notFound();

  const isOwn = listing.ownerId === member?.id;
  const myCities = new Set(isOwn ? [] : member?.homes.map((h) => h.city));
  const wantsYou = listing.wantsToVisit.find((city) => myCities.has(city));
  const speedShare = Math.min((listing.wifiMbps ?? 0) / 500, 1);

  const facts = [
    { icon: Building2, label: listing.kind },
    {
      icon: BedDouble,
      label: [
        listing.bedrooms > 0 && plural(listing.bedrooms, "bedroom"),
        plural(listing.beds, "bed"),
      ]
        .filter(Boolean)
        .join(", "),
    },
    { icon: Users, label: `Up to ${plural(listing.guests, "guest")}` },
    ...(listing.sizeM2 ? [{ icon: Ruler, label: `${listing.sizeM2} m²` }] : []),
  ];

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pt-6 pb-36 sm:px-8 md:pb-20">
      {!listing.isPublic && isOwn && (
        <p className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-3.5 text-white">
          <span>
            <span className="font-semibold">Only you can see this.</span> It
            looks like this once it&apos;s public.
          </span>
          <Link
            href={editorPath(listing.id)}
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:bg-white/90"
          >
            Back to editing
          </Link>
        </p>
      )}
      <Link
        href="/explore"
        className="inline-flex items-center gap-1.5 rounded-full py-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All homes
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="max-w-3xl text-3xl leading-[1.08] font-bold tracking-[-0.025em] sm:text-4xl lg:text-[2.75rem]">
            {listing.title || `Your home in ${listing.city}`}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1 font-medium">
              <MapPin className="size-4 text-primary" aria-hidden />
              {[listing.neighborhood, listing.city, listing.country]
                .filter(Boolean)
                .join(", ")}
            </span>
            {listing.reviewCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Star className="size-4 fill-ink" aria-hidden />
                <span className="font-semibold">
                  {listing.rating.toFixed(2)}
                </span>
                <span className="text-muted-foreground">
                  ({listing.reviewCount} review
                  {listing.reviewCount === 1 ? "" : "s"})
                </span>
              </span>
            ) : (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold">
                New home
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm font-medium hover:bg-secondary"
          >
            <Share className="size-4" aria-hidden /> Share
          </button>
          <SaveButton
            label={`${listing.city} home`}
            className="border shadow-none"
          />
        </div>
      </div>

      {listing.photos.length > 0 ? (
        <PhotoGallery photos={listing.photos} city={listing.city} />
      ) : (
        <div className="mt-6 grid gap-2 overflow-hidden rounded-2xl sm:h-[440px] sm:grid-cols-4 sm:grid-rows-2 sm:gap-3 lg:h-[520px]">
          <HomeCover
            scene={listing.gallery[0]!}
            title={`View from the desk in ${listing.city}`}
            className="aspect-[4/3] w-full sm:col-span-3 sm:row-span-2 sm:aspect-auto sm:h-full"
          />
          <HomeCover
            scene={listing.gallery[1]!}
            className="hidden h-full w-full sm:block"
          />
          <HomeCover
            scene={listing.gallery[2]!}
            className="hidden h-full w-full sm:block"
          />
        </div>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
        <div>
          <ul className="flex flex-wrap gap-2">
            {facts.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-2 rounded-full bg-card px-3.5 py-2 text-sm font-medium shadow-card"
              >
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {label}
              </li>
            ))}
          </ul>

          {/* Work setup: the part a remote worker checks first */}
          <section
            aria-labelledby="work-title"
            className="mt-8 rounded-2xl bg-ink p-5 text-white sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="work-title" className="text-2xl font-bold tracking-tight">
                Ready for Monday morning
              </h2>
              {listing.wifiTested && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  <BadgeCheck className="size-4 text-accent" aria-hidden />{" "}
                  Wi-Fi measured with Swapyx
                </span>
              )}
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-white/[0.06] p-4 sm:row-span-2">
                <p className="inline-flex items-center gap-2 text-sm text-white/70">
                  <Wifi className="size-4" aria-hidden />{" "}
                  {listing.wifiTested
                    ? "Wi-Fi, measured on site"
                    : listing.wifiMbps
                      ? "Wi-Fi, as the host says"
                      : "Wi-Fi"}
                </p>
                <p className="mt-3 font-display text-5xl font-bold tabular-nums">
                  {listing.wifiMbps ?? "–"}
                  <span className="ml-1.5 text-xl font-semibold text-white/70">
                    Mbps
                  </span>
                </p>
                <div
                  className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"
                  aria-hidden
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-accent to-[#ffd9a0]"
                    style={{ width: `${speedShare * 100}%` }}
                  />
                </div>
                <p className="mt-2 flex justify-between text-xs text-white/60">
                  <span>Video calls need ~10</span>
                  <span>
                    {listing.wifiTested
                      ? `Tested ${listing.wifiTested}`
                      : "Not tested yet"}
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.06] p-4">
                <p className="inline-flex items-center gap-2 text-sm text-white/70">
                  <Laptop className="size-4" aria-hidden /> Workspace
                </p>
                <p className="mt-1.5 font-semibold">{listing.workspace}</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {listing.workExtras.map((extra) => (
                    <li
                      key={extra}
                      className="rounded-full bg-white/10 px-2 py-0.5 text-xs"
                    >
                      {extra}
                    </li>
                  ))}
                </ul>
              </div>
              <div
                className={cn(
                  "grid gap-3",
                  listing.coworking.count > 0 && "grid-cols-2",
                )}
              >
                <div className="rounded-xl bg-white/[0.06] p-4">
                  <p className="inline-flex items-center gap-2 text-sm text-white/70">
                    <Clock className="size-4" aria-hidden /> Time zone
                  </p>
                  <p className="mt-1.5 font-display text-xl font-semibold">
                    {listing.timezone}
                  </p>
                </div>
                {listing.coworking.count > 0 && (
                  <div className="rounded-xl bg-white/[0.06] p-4">
                    <p className="inline-flex items-center gap-2 text-sm text-white/70">
                      <Building2 className="size-4" aria-hidden /> Coworking
                    </p>
                    <p className="mt-1.5 font-display text-xl font-semibold">
                      {listing.coworking.count} nearby
                    </p>
                  </div>
                )}
              </div>
            </div>
            {listing.coworking.count > 0 && (
              <p className="mt-4 text-sm text-white/70">
                Closest: {listing.coworking.name},{" "}
                {listing.coworking.walkMinutes} min walk.
              </p>
            )}
          </section>

          <div className="mt-10">
            <Section title="About the home">
              <p className="max-w-[62ch] text-lg leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                {listing.description || "No description yet."}
              </p>
            </Section>

            <Section title={`Meet ${listing.host.name}`}>
              <div className="flex flex-col gap-5 rounded-2xl bg-card p-5 shadow-card sm:flex-row sm:items-start">
                <Avatar
                  initials={listing.host.initials}
                  tone={listing.host.tone}
                  className="size-16 text-xl"
                />
                <div className="flex-1">
                  <p className="flex items-center gap-1.5 font-display text-xl font-semibold">
                    {listing.host.name}
                    {listing.host.verified && (
                      <BadgeCheck
                        className="size-5 text-primary"
                        aria-label="Verified"
                      />
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {listing.host.work} · {listing.host.swaps} swaps · Member
                    since {listing.host.memberSince}
                  </p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-sm">
                    <Languages
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                    {listing.host.languages.join(", ")}
                  </p>
                  <div className="mt-4">
                    <p className="text-sm font-semibold">Wants to visit</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {listing.wantsToVisit.map((city) => {
                        const you = myCities.has(city);
                        return (
                          <li
                            key={city}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium",
                              you ? "bg-accent text-ink" : "bg-secondary",
                            )}
                          >
                            {you && (
                              <ArrowLeftRight
                                className="size-3.5"
                                aria-hidden
                              />
                            )}
                            {city}
                            {you && (
                              <span className="-ml-1 font-normal">
                                , your city
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </Section>

            <Section title="When it's free">
              <ol className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {MONTHS.map((month) => {
                  const free = listing.available.includes(month);
                  return (
                    <li
                      key={month}
                      className={cn(
                        "rounded-lg py-3 text-center text-sm font-semibold",
                        free
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-muted-foreground line-through decoration-1",
                      )}
                    >
                      {month}
                      <span className="sr-only">
                        {free ? ", free" : ", not free"}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-3 text-sm text-muted-foreground">
                Stays from {listing.stay.minWeeks} to {listing.stay.maxWeeks}{" "}
                weeks.
              </p>
            </Section>

            {listing.amenities.length > 0 && (
              <Section title="What's there">
                <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {listing.amenities.map((amenity) => (
                    <li key={amenity} className="flex items-center gap-3">
                      <span className="flex size-7 items-center justify-center rounded-full bg-success-soft">
                        <Check className="size-4 text-success" aria-hidden />
                      </span>
                      {amenity}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {listing.rules.length > 0 && (
              <Section title="House rules">
                <ul className="space-y-2">
                  {listing.rules.map((rule) => (
                    <li key={rule} className="flex gap-3">
                      <span
                        aria-hidden
                        className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent"
                      />
                      {rule}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Section
              title={
                listing.reviews.length
                  ? `${listing.reviewCount} reviews`
                  : "Reviews"
              }
            >
              {listing.reviews.length ? (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {listing.reviews.map((review) => (
                    <li
                      key={review.author + review.when}
                      className="rounded-2xl bg-card p-5 shadow-card"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar initials={review.initials} tone={review.tone} />
                        <div>
                          <p className="font-semibold">
                            {review.author}{" "}
                            <span className="font-normal text-muted-foreground">
                              from {review.from}
                            </span>
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {[review.stay, review.when]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 leading-relaxed">{review.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed bg-card px-5 py-8 text-center text-muted-foreground">
                  {listing.host.name} is new to Swapyx. Be the first to stay and
                  review.
                </p>
              )}
            </Section>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {wantsYou && (
            <p className="mb-3 flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium">
              <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
              {listing.host.name} wants to visit {wantsYou}. A swap fits.
            </p>
          )}
          {isOwn ? (
            <div
              id="request"
              className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6"
            >
              <h2 className="font-display text-xl font-semibold">
                This is your home
              </h2>
              <p className="mt-1 text-muted-foreground">
                {listing.isPublic
                  ? "Other members see this page and can ask you for a stay here."
                  : "Members will ask you for a stay from here."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={editorPath(listing.id)}
                  className={actionClass("primary")}
                >
                  Edit
                </Link>
                <Link
                  href={editorPath(listing.id, "calendar")}
                  className={actionClass()}
                >
                  Calendar
                </Link>
              </div>
            </div>
          ) : !listing.isPublic ? (
            <div
              id="request"
              className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6"
            >
              <h2 className="font-display text-xl font-semibold">
                Not taking new requests
              </h2>
              <p className="mt-1 text-muted-foreground">
                You see this home because of your swap with {listing.host.name}.
                A confirmed swap goes ahead as agreed.
              </p>
              <Link href="/swaps" className={actionClass("primary", "mt-4")}>
                Your swaps
              </Link>
            </div>
          ) : (
            <RequestCard
              listing={listing}
              canBuyPoints={getBilling() !== null}
              needsMembership={
                member !== null &&
                (await missingMembership(member.id, "trial")) !== null
              }
              member={
                member && {
                  points: member.points.available,
                  homes: member.homes.map((home) => ({
                    ...home,
                    cover: coverFor(home.id, home.photoUrl),
                  })),
                }
              }
            />
          )}
          {!isOwn && (
            <Link
              href={`/legal/report?home=${listing.id}`}
              className="mt-4 inline-flex items-center gap-1.5 px-1 text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              <Flag className="size-3.5" aria-hidden /> Report this home or its
              host
            </Link>
          )}
        </aside>
      </div>

      {/* Small screens: a bar above the tab bar that jumps to the request card */}
      {!isOwn && listing.isPublic && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t bg-card/95 px-5 py-3 backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">
              {listing.swapTypes.includes("swap") ? (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <ArrowLeftRight className="size-4" aria-hidden /> Swap
                </span>
              ) : null}
              {listing.swapTypes.length > 1 && (
                <span className="text-muted-foreground"> or </span>
              )}
              {listing.swapTypes.includes("points") ? (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Coins className="size-4" aria-hidden />{" "}
                  {listing.pointsPerNight} pts/night
                </span>
              ) : null}
            </p>
            <a
              href="#request"
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Request
            </a>
          </div>
        </div>
      )}
    </main>
  );
}
