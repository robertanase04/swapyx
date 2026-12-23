import { BadgeCheck, Flag, Languages, Pencil, Star } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { HomeCover } from "@/components/brand/home-cover";
import { getMember } from "@/modules/auth/server";
import { getPublicMember } from "@/modules/members/server";
import { coverFor, RATING } from "@/modules/search";

const load = async (id: string) =>
  getPublicMember(id, (await getMember())?.id ?? null);

export async function generateMetadata({
  params,
}: PageProps<"/members/[id]">): Promise<Metadata> {
  const member = await load((await params).id);
  if (!member) return { robots: { index: false } };
  return {
    title: `${member.name} · Swapyx`,
    ...(!member.inSearchEngines && { robots: { index: false } }),
  };
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10 border-t pt-8">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** A member as everyone else sees them. */
export default async function MemberPage({
  params,
}: PageProps<"/members/[id]">) {
  const { id } = await params;
  const [member, viewer, t, tHome, tProfile, format] = await Promise.all([
    load(id),
    getMember(),
    getTranslations("memberPage"),
    getTranslations("home"),
    getTranslations("profile"),
    getFormatter(),
  ]);
  if (!member) notFound();
  const isOwn = viewer?.id === member.id;

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      {isOwn && (
        <p className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary-soft px-5 py-3.5 text-sm">
          {t("own")}
          <Link href="/account/profile" className={actionClass("outline")}>
            <Pencil className="size-4" aria-hidden /> {t("edit")}
          </Link>
        </p>
      )}

      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar
          photo={member.photo}
          initials={member.initials}
          tone={member.tone}
          className="size-24 text-3xl"
        />
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight break-words sm:text-4xl">
            {member.name}
            {member.verified && (
              <BadgeCheck
                className="size-6 shrink-0 text-primary"
                aria-label={tProfile("verified")}
              />
            )}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {[
              member.work,
              tHome("hostSwaps", { count: member.swaps }),
              tHome("memberSince", {
                year: String(new Date(member.joinedAt).getUTCFullYear()),
              }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {member.rating.average !== null && (
              <span className="inline-flex items-center gap-1">
                <Star className="size-4 fill-ink" aria-hidden />
                <span className="font-semibold">
                  {format.number(member.rating.average, RATING)}
                </span>
                <span className="text-muted-foreground">
                  ({tHome("reviewCount", { count: member.rating.count })})
                </span>
              </span>
            )}
            {member.languages.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Languages
                  className="size-4 text-muted-foreground"
                  aria-hidden
                />
                {member.languages.join(", ")}
              </span>
            )}
          </p>
        </div>
      </div>

      {member.bio && (
        <p className="mt-6 max-w-[65ch] text-lg leading-relaxed break-words whitespace-pre-line">
          {member.bio}
        </p>
      )}

      {member.wantsToVisit.length > 0 && (
        <div className="mt-6">
          <h2 className="text-sm font-semibold">{tHome("wantsToVisit")}</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {member.wantsToVisit.map((city) => (
              <li
                key={city}
                className="rounded-full bg-secondary px-3 py-1 text-sm font-medium"
              >
                {city}
              </li>
            ))}
          </ul>
        </div>
      )}

      {member.homes.length > 0 && (
        <Section title={t("homes", { count: member.homes.length })}>
          <ul className="grid gap-5 sm:grid-cols-2">
            {member.homes.map((home) => (
              <li key={home.id}>
                <Link
                  href={`/homes/${home.id}`}
                  className="group block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <HomeCover
                    scene={coverFor(home.id, home.photo)}
                    className="aspect-[4/3] w-full rounded-2xl shadow-card"
                  />
                  <span className="mt-3 block font-display text-lg font-semibold group-hover:underline">
                    {home.city}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {home.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={tHome("reviews")}>
        {member.reviews.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2">
            {member.reviews.map((review) => (
              <li
                key={review.id}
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
                <p className="mt-3 leading-relaxed break-words">
                  {review.body}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed bg-card px-5 py-8 text-center text-muted-foreground">
            {t("noReviews")}
          </p>
        )}
      </Section>

      {!isOwn && (
        <Link
          href={`/legal/report?member=${member.id}`}
          className="mt-10 inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          <Flag className="size-3.5" aria-hidden /> {t("report")}
        </Link>
      )}
    </main>
  );
}
