import { ArrowRight, Check, PartyPopper, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { actionClass, Panel, Row } from "@/components/account/ui";
import { ListingCard } from "@/components/app/listing-card";
import { EditorList } from "@/components/hosting/editor-nav";
import {
  PauseButton,
  PublishButton,
  RemoveButton,
} from "@/components/hosting/home-actions";
import {
  BONUS_POINTS,
  FOUNDING_HOMES,
  FOUNDING_MONTHS,
  hasFoundingOffer,
  ownHomeCheck,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { getKnown } from "@/lib/known-server";
import { missingMembership } from "@/modules/billing/server";
import { EDITOR_SECTIONS, editorPath, verifyPath } from "@/modules/hosting";
import {
  getEditor,
  photosEnabled,
  previewCard,
} from "@/modules/hosting/server";
import { operator } from "@/modules/legal";

export default async function EditorOverview({
  params,
}: PageProps<"/homes/[id]/edit">) {
  const { id } = await params;
  const { member, home, photos, blockers, progress } = await getEditor(id);
  const t = await getTranslations("publishing");
  const tCheck = await getTranslations("homeCheck");
  const check = await ownHomeCheck(getDb(), home.id);
  const known = await getKnown();
  const isPublic = home.status === "published";
  const ready = blockers.length === 0;
  const needsMembership =
    !isPublic && (await missingMembership(member.id, "trial")) !== null;
  const free = needsMembership && (await hasFoundingOffer(getDb(), member.id));
  const better = EDITOR_SECTIONS.filter(
    (section) =>
      progress[section] === "optional" &&
      (section !== "photos" || photosEnabled()),
  );
  const improve = {
    photos: "improvePhotos",
    work: "improveWork",
    comforts: "improveComforts",
  } as const;

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
        <section className="rounded-2xl bg-ink p-6 text-white sm:p-8">
          {isPublic ? (
            <>
              <span className="flex size-11 items-center justify-center rounded-xl bg-white/10 text-accent">
                <PartyPopper className="size-6" aria-hidden />
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight">
                {t("publicTitle")}
              </h2>
              <p className="mt-2 max-w-[46ch] text-white/75">
                {t("publicBody")}
              </p>
              <Link
                href="/explore"
                className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 font-semibold text-ink transition hover:bg-white/90"
              >
                {t("findWhere")}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          ) : home.moderationHiddenAt ? (
            <>
              <h2 className="text-3xl font-bold tracking-tight">
                {t("moderatedTitle")}
              </h2>
              <p className="mt-2 max-w-[46ch] text-white/75">
                {t("moderatedText")}
              </p>
              <p className="mt-3 max-w-[46ch] text-white/75">
                {t.rich("moderatedContact", {
                  email: operator.legalEmail,
                  link: (words) => (
                    <a
                      href={`mailto:${operator.legalEmail}`}
                      className="font-semibold text-white underline underline-offset-2"
                    >
                      {words}
                    </a>
                  ),
                })}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-3xl font-bold tracking-tight">
                {t(
                  home.membershipPausedAt
                    ? "hiddenTitle"
                    : home.status === "paused"
                      ? "pausedTitle"
                      : ready
                        ? "readyTitle"
                        : "almostTitle",
                )}
              </h2>
              <p className="mt-2 max-w-[46ch] text-white/75">
                {t(
                  home.membershipPausedAt
                    ? "hiddenBody"
                    : ready
                      ? "readyBody"
                      : "needsBody",
                )}
              </p>
              {!ready && (
                <ul className="mt-5 divide-y divide-white/10 rounded-xl bg-white/[0.06]">
                  {blockers.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={editorPath(home.id, item.section)}
                        className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-white/[0.06]"
                      >
                        <span
                          aria-hidden
                          className="size-4 shrink-0 rounded-full border-2 border-accent"
                        />
                        <span className="flex-1">{known(item.message)}</span>
                        <ArrowRight
                          className="size-4 text-white/60"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {needsMembership && (
                <p className="mt-4 max-w-[46ch] rounded-xl bg-white/[0.06] px-4 py-3 text-sm">
                  {free
                    ? t("founding", {
                        homes: FOUNDING_HOMES,
                        months: FOUNDING_MONTHS,
                      })
                    : t.rich("needsMembership", {
                        link: (words) => (
                          <Link
                            href="/account/membership"
                            className="font-semibold underline underline-offset-2"
                          >
                            {words}
                          </Link>
                        ),
                      })}
                </p>
              )}
              {ready && (!needsMembership || free) && (
                <div className="mt-6">
                  <PublishButton
                    listingId={home.id}
                    label={t(
                      home.status === "paused" ? "publicAgain" : "publish",
                    )}
                    className="bg-accent text-ink hover:bg-accent/90"
                  />
                </div>
              )}
            </>
          )}
        </section>
        <div>
          <p className="mb-3 text-sm font-semibold text-muted-foreground">
            {t("inSearch")}
          </p>
          {/* A picture of the card, not a way into the page. */}
          <div inert>
            <ListingCard listing={previewCard(home, member, photos[0]?.url)} />
          </div>
        </div>
      </div>

      <EditorList listingId={home.id} progress={progress} />

      <Panel
        title={tCheck(check.state === "verified" ? "verifiedTitle" : "title")}
        action={
          <Link
            href={verifyPath(home.id)}
            className={actionClass(
              check.state === "verified" || check.state === "submitted"
                ? "outline"
                : "primary",
            )}
          >
            <ShieldCheck className="size-4" aria-hidden />
            {tCheck("open")}
          </Link>
        }
      >
        <p className="text-muted-foreground">
          {tCheck(
            check.state === "verified"
              ? "cardVerified"
              : check.state === "submitted"
                ? "cardWaiting"
                : check.state === "rejected" || check.state === "revoked"
                  ? "cardFailed"
                  : "cardNone",
          )}
        </p>
        {check.bonusLeft && check.state !== "verified" && (
          <p className="mt-2 text-sm font-semibold">
            {tCheck("bonus", { points: BONUS_POINTS })}
          </p>
        )}
      </Panel>

      {better.length > 0 && (
        <Panel title={t("better")} description={t("betterHint")}>
          <ul className="divide-y">
            {better.map((section) => (
              <li key={section}>
                <Link
                  href={editorPath(home.id, section)}
                  className="group flex items-center gap-3 py-3"
                >
                  <Check
                    className="size-4 text-muted-foreground/50"
                    aria-hidden
                  />
                  <span className="flex-1 group-hover:underline">
                    {t(improve[section as keyof typeof improve])}
                  </span>
                  <ArrowRight
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel>
        {isPublic && (
          <Row
            label={t("breakTitle")}
            value={t("breakBody")}
            muted
            action={<PauseButton listingId={home.id} />}
          />
        )}
        <Row
          label={t("removeTitle")}
          value={t("removeBody")}
          muted
          action={
            <RemoveButton
              listingId={home.id}
              name={home.title || t("yourHomeIn", { city: home.city })}
            />
          }
        />
      </Panel>
    </div>
  );
}
