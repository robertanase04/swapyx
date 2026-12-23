import { ArrowRight, Check, PartyPopper } from "lucide-react";
import Link from "next/link";
import { Panel, Row } from "@/components/account/ui";
import { ListingCard } from "@/components/app/listing-card";
import { EditorList } from "@/components/hosting/editor-nav";
import {
  PauseButton,
  PublishButton,
  RemoveButton,
} from "@/components/hosting/home-actions";
import {
  FOUNDING_HOMES,
  FOUNDING_MONTHS,
  hasFoundingOffer,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { missingMembership } from "@/modules/billing/server";
import { EDITOR_SECTIONS, editorPath } from "@/modules/hosting";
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
    photos: "Add photos. Homes with photos get asked first.",
    work: "Test your Wi-Fi and tell guests where they can work.",
    comforts: "Add what's there and your house rules.",
  };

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
                Your home is public
              </h2>
              <p className="mt-2 max-w-[46ch] text-white/75">
                Members can find it and ask for a stay. Keep the calendar up to
                date, and requests will fit your plans.
              </p>
              <Link
                href="/explore"
                className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 font-semibold text-ink transition hover:bg-white/90"
              >
                Find where to go
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          ) : home.moderationHiddenAt ? (
            <>
              <h2 className="text-3xl font-bold tracking-tight">
                We hid your home
              </h2>
              <p className="mt-2 max-w-[46ch] text-white/75">
                Someone reported it, and we found that it breaks our rules or
                the law. The reasons are in the e-mail we sent you. You can
                still edit it, and stays you agreed to go ahead.
              </p>
              <p className="mt-3 max-w-[46ch] text-white/75">
                Fixed it, or think we&apos;re wrong? Write to{" "}
                <a
                  href={`mailto:${operator.legalEmail}`}
                  className="font-semibold text-white underline underline-offset-2"
                >
                  {operator.legalEmail}
                </a>
                .
              </p>
            </>
          ) : (
            <>
              <h2 className="text-3xl font-bold tracking-tight">
                {home.membershipPausedAt
                  ? "Your home is hidden"
                  : home.status === "paused"
                    ? "Your home is paused"
                    : ready
                      ? "Ready when you are"
                      : "Almost there"}
              </h2>
              <p className="mt-2 max-w-[46ch] text-white/75">
                {home.membershipPausedAt
                  ? "Your membership ended, so other members can't find it. Stays you agreed to go ahead, and it's public again as soon as you have a membership."
                  : ready
                    ? "Once it's public, members can find it and ask for a stay. Nothing is agreed until you say yes."
                    : "This is what your home still needs before others can see it."}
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
                        <span className="flex-1">{item.message}</span>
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
                  {free ? (
                    <>
                      Yours can be one of the first {FOUNDING_HOMES} homes:
                      publish it and your membership is free for{" "}
                      {FOUNDING_MONTHS} months. No card needed, and nothing
                      renews by itself.
                    </>
                  ) : (
                    <>
                      Publishing takes a membership; its trial is enough.{" "}
                      <Link
                        href="/account/membership"
                        className="font-semibold underline underline-offset-2"
                      >
                        Start yours
                      </Link>
                    </>
                  )}
                </p>
              )}
              {ready && (!needsMembership || free) && (
                <div className="mt-6">
                  <PublishButton
                    listingId={home.id}
                    label={
                      home.status === "paused"
                        ? "Make it public again"
                        : "Publish your home"
                    }
                    className="bg-accent text-ink hover:bg-accent/90"
                  />
                </div>
              )}
            </>
          )}
        </section>
        <div>
          <p className="mb-3 text-sm font-semibold text-muted-foreground">
            In search
          </p>
          {/* A picture of the card, not a way into the page. */}
          <div inert>
            <ListingCard listing={previewCard(home, member, photos[0]?.url)} />
          </div>
        </div>
      </div>

      <EditorList listingId={home.id} progress={progress} />

      {better.length > 0 && (
        <Panel
          title="Would make it better"
          description="None of these is required."
        >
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
                    {improve[section as keyof typeof improve]}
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
            label="Take a break"
            value="Hides your home from search. Stays you agreed to go ahead."
            muted
            action={<PauseButton listingId={home.id} />}
          />
        )}
        <Row
          label="Remove this home"
          value="Not possible while a stay is agreed or a request is open."
          muted
          action={
            <RemoveButton
              listingId={home.id}
              name={home.title || `your home in ${home.city}`}
            />
          }
        />
      </Panel>
    </div>
  );
}
