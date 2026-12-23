import { listingSearchSchema } from "@swapyx/validation";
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
  ShieldCheck,
  Star,
  Users,
  Wifi,
} from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { PhotoGallery } from "@/components/app/photo-gallery";
import { SaveButton } from "@/components/app/save-button";
import { HomeCover } from "@/components/brand/home-cover";
import { datesIn } from "@/lib/dates";
import { formatArea } from "@/lib/units";
import { hasVerifiedId } from "@/modules/account/server";
import { getMember } from "@/modules/auth/server";
import { getBilling, missingMembership } from "@/modules/billing/server";
import { editorPath } from "@/modules/hosting";
import { coverFor, RATING } from "@/modules/search";
import { getHomeDetail } from "@/modules/search/server";
import { RequestCard } from "./request-card";

/** Once per request, for the page and its title. */
const loadHome = cache(async (id: string) =>
  getHomeDetail(id, (await getMember())?.id ?? null),
);

export async function generateMetadata({
  params,
}: PageProps<"/homes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [listing, t] = await Promise.all([
    loadHome(id),
    getTranslations("home"),
  ]);
  return {
    title: listing
      ? `${listing.title || t("yourHome")} · ${listing.city} · Swapyx`
      : `${t("metaTitle")} · Swapyx`,
    ...(listing?.inSearchEngines === false && { robots: { index: false } }),
  };
}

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

export default async function HomePage({
  params,
  searchParams,
}: PageProps<"/homes/[id]">) {
  const { id } = await params;
  const { checkIn, checkOut } = await searchParams;
  const chosen = listingSearchSchema.safeParse({ checkIn, checkOut }).data;
  const [listing, member, t, tListing, format, locale] = await Promise.all([
    loadHome(id),
    getMember(),
    getTranslations("home"),
    getTranslations("listing"),
    getFormatter(),
    getLocale(),
  ]);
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
        listing.bedrooms > 0 && t("bedrooms", { count: listing.bedrooms }),
        t("beds", { count: listing.beds }),
      ]
        .filter(Boolean)
        .join(", "),
    },
    { icon: Users, label: t("guests", { count: listing.guests }) },
    ...(listing.sizeM2
      ? [
          {
            icon: Ruler,
            label: formatArea(
              listing.sizeM2,
              member?.units ?? "metric",
              format,
            ),
          },
        ]
      : []),
  ];

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pt-6 pb-36 sm:px-8 md:pb-20">
      {!listing.isPublic && isOwn && (
        <p className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-3.5 text-white">
          <span>
            {t.rich("onlyYou", {
              b: (words) => <span className="font-semibold">{words}</span>,
            })}
          </span>
          <Link
            href={editorPath(listing.id)}
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:bg-white/90"
          >
            {t("backToEditing")}
          </Link>
        </p>
      )}
      <Link
        href="/explore"
        className="inline-flex items-center gap-1.5 rounded-full py-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> {t("allHomes")}
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="max-w-3xl text-3xl leading-[1.08] font-bold tracking-[-0.025em] sm:text-4xl lg:text-[2.75rem]">
            {listing.title || t("yourHomeIn", { city: listing.city })}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1 font-medium">
              <MapPin className="size-4 text-primary" aria-hidden />
              {[listing.neighborhood, listing.city, listing.country]
                .filter(Boolean)
                .join(", ")}
            </span>
            {listing.homeVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 font-semibold text-success">
                <ShieldCheck className="size-4" aria-hidden />
                {t("homeVerified")}
              </span>
            )}
            {listing.reviewCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Star className="size-4 fill-ink" aria-hidden />
                <span className="font-semibold">
                  {format.number(listing.rating, RATING)}
                </span>
                <span className="text-muted-foreground">
                  ({t("reviewCount", { count: listing.reviewCount })})
                </span>
              </span>
            ) : (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold">
                {t("newHome")}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm font-medium hover:bg-secondary"
          >
            <Share className="size-4" aria-hidden /> {t("share")}
          </button>
          <SaveButton
            label={tListing("homeIn", { city: listing.city })}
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
            title={t("deskView", { city: listing.city })}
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
                {t("workTitle")}
              </h2>
              {listing.wifiTested && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  <BadgeCheck className="size-4 text-accent" aria-hidden />{" "}
                  {t("wifiMeasured")}
                </span>
              )}
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-white/[0.06] p-4 sm:row-span-2">
                <p className="inline-flex items-center gap-2 text-sm text-white/70">
                  <Wifi className="size-4" aria-hidden />{" "}
                  {listing.wifiTested
                    ? t("wifiOnSite")
                    : listing.wifiMbps
                      ? t("wifiByHost")
                      : t("wifi")}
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
                  <span>{t("callsNeed")}</span>
                  <span>
                    {listing.wifiTested
                      ? t("tested", { when: listing.wifiTested })
                      : t("notTested")}
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.06] p-4">
                <p className="inline-flex items-center gap-2 text-sm text-white/70">
                  <Laptop className="size-4" aria-hidden /> {t("workspace")}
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
                    <Clock className="size-4" aria-hidden /> {t("timeZone")}
                  </p>
                  <p className="mt-1.5 font-display text-xl font-semibold">
                    {listing.timezone}
                  </p>
                </div>
                {listing.coworking.count > 0 && (
                  <div className="rounded-xl bg-white/[0.06] p-4">
                    <p className="inline-flex items-center gap-2 text-sm text-white/70">
                      <Building2 className="size-4" aria-hidden />{" "}
                      {t("coworking")}
                    </p>
                    <p className="mt-1.5 font-display text-xl font-semibold">
                      {t("nearby", { count: listing.coworking.count })}
                    </p>
                  </div>
                )}
              </div>
            </div>
            {listing.coworking.count > 0 && (
              <p className="mt-4 text-sm text-white/70">
                {t("closest", {
                  name: listing.coworking.name,
                  minutes: listing.coworking.walkMinutes,
                })}
              </p>
            )}
          </section>

          <div className="mt-10">
            <Section title={t("about")}>
              <p className="max-w-[62ch] text-lg leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                {listing.description || t("noDescription")}
              </p>
            </Section>

            <Section title={t("meet", { name: listing.host.name })}>
              <div className="flex flex-col gap-5 rounded-2xl bg-card p-5 shadow-card sm:flex-row sm:items-start">
                <Avatar
                  photo={listing.host.photo}
                  initials={listing.host.initials}
                  tone={listing.host.tone}
                  className="size-16 text-xl"
                />
                <div className="flex-1">
                  <p className="flex items-center gap-1.5 font-display text-xl font-semibold">
                    <Link
                      href={`/members/${listing.ownerId}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {listing.host.name}
                    </Link>
                    {listing.host.verified && (
                      <BadgeCheck
                        className="size-5 text-primary"
                        aria-label={t("verified")}
                      />
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {[
                      listing.host.work,
                      t("hostSwaps", { count: listing.host.swaps }),
                      t("memberSince", { year: listing.host.memberSince }),
                    ].join(" · ")}
                  </p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-sm">
                    <Languages
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                    {listing.host.languages.join(", ")}
                  </p>
                  <div className="mt-4">
                    <p className="text-sm font-semibold">{t("wantsToVisit")}</p>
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
                            {you ? t("yourCity", { city }) : city}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </Section>

            <Section title={t("whenFree")}>
              <ol className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {Array.from({ length: 12 }, (_, index) => {
                  const month = index + 1;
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
                      {datesIn(locale).monthName(month)}
                      <span className="sr-only">
                        , {t(free ? "free" : "notFree")}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-3 text-sm text-muted-foreground">
                {t("stays", {
                  min: listing.stay.minWeeks,
                  max: listing.stay.maxWeeks,
                })}
              </p>
            </Section>

            {listing.amenities.length > 0 && (
              <Section title={t("whatsThere")}>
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
              <Section title={t("rules")}>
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
                  ? t("reviewCount", { count: listing.reviewCount })
                  : t("reviews")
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
                        <Avatar
                          photo={review.photo}
                          initials={review.initials}
                          tone={review.tone}
                        />
                        <div>
                          <p className="font-semibold">{review.author}</p>
                          <p className="text-sm text-muted-foreground">
                            {review.when}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 leading-relaxed">{review.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed bg-card px-5 py-8 text-center text-muted-foreground">
                  {t("noReviews", { name: listing.host.name })}
                </p>
              )}
            </Section>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {wantsYou && (
            <p className="mb-3 flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium">
              <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
              {t("swapFits", { name: listing.host.name, city: wantsYou })}
            </p>
          )}
          {isOwn ? (
            <div
              id="request"
              className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6"
            >
              <h2 className="font-display text-xl font-semibold">
                {t("ownTitle")}
              </h2>
              <p className="mt-1 text-muted-foreground">
                {t(listing.isPublic ? "ownPublic" : "ownPrivate")}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={editorPath(listing.id)}
                  className={actionClass("primary")}
                >
                  {t("edit")}
                </Link>
                <Link
                  href={editorPath(listing.id, "calendar")}
                  className={actionClass()}
                >
                  {t("calendar")}
                </Link>
              </div>
            </div>
          ) : !listing.isPublic ? (
            <div
              id="request"
              className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6"
            >
              <h2 className="font-display text-xl font-semibold">
                {t("closedTitle")}
              </h2>
              <p className="mt-1 text-muted-foreground">
                {t("closedBody", { name: listing.host.name })}
              </p>
              <Link href="/swaps" className={actionClass("primary", "mt-4")}>
                {t("yourSwaps")}
              </Link>
            </div>
          ) : (
            <RequestCard
              listing={listing}
              dates={
                chosen?.checkIn && chosen.checkOut
                  ? { checkIn: chosen.checkIn, checkOut: chosen.checkOut }
                  : null
              }
              needsVerifiedId={
                listing.verifiedOnly === true &&
                member !== null &&
                !(await hasVerifiedId(member.id))
              }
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
              <Flag className="size-3.5" aria-hidden /> {t("report")}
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
                  <ArrowLeftRight className="size-4" aria-hidden />{" "}
                  {tListing("swap")}
                </span>
              ) : null}
              {listing.swapTypes.length > 1 && (
                <span className="text-muted-foreground"> / </span>
              )}
              {listing.swapTypes.includes("points") ? (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Coins className="size-4" aria-hidden />{" "}
                  {tListing("pointsPerNight", {
                    points: listing.pointsPerNight,
                  })}
                </span>
              ) : null}
            </p>
            <a
              href="#request"
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              {t("request")}
            </a>
          </div>
        </div>
      )}
    </main>
  );
}
