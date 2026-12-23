import { getHomeCheck } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, Pill } from "@/components/account/ui";
import { AnswerForm } from "@/components/admin/answer-form";
import { adminPage, adminTitle, Fact } from "@/components/admin/ui";
import { datesIn } from "@/lib/dates";
import { answerHomeCheck, distanceText } from "@/modules/admin";
import { requireStaff } from "@/modules/auth/server";
import { countryName } from "@/modules/search";

const dates = datesIn("en");

export const metadata: Metadata = { title: "Verify a home · Swapyx" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Further than a phone's position is usually off. */
const FAR_METRES = 500;

const photoNames: Record<string, string> = {
  inside: "In a room",
  door: "At the front door",
};
const outcomes: Record<string, string> = {
  verified: "Verified",
  rejected: "Not verified",
  revoked: "Taken back",
  ended: "Ended: withdrawn, or the home moved",
  started: "The owner has a code and hasn't sent photos",
};

export default async function HomeCheckPage({
  params,
}: PageProps<"/admin/homes/[id]">) {
  const { id } = await params;
  await requireStaff(`/admin/homes/${id}`);
  const detail = UUID.test(id) ? await getHomeCheck(getDb(), id) : null;
  if (!detail) notFound();
  const { check, home, owner, photos, nearby, earlier } = detail;
  const waiting = check.status === "submitted";

  return (
    <main className={adminPage}>
      <Link
        href="/admin/homes"
        className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All homes to verify
      </Link>
      <h1 className={`mt-3 ${adminTitle}`}>{home.title}</h1>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {waiting && (
            <Panel
              title="Photos they took now"
              description="Both should show this code, written by hand."
              action={
                <span className="rounded-xl bg-ink px-4 py-2 font-mono text-2xl font-bold tracking-[0.15em] text-white">
                  {check.code}
                </span>
              }
            >
              <ul className="grid gap-4 sm:grid-cols-2">
                {photos.map((photo) => {
                  const src = `/api/v1/admin/home-check-photos/${photo.id}`;
                  return (
                    <li key={photo.id}>
                      <a href={src} target="_blank" rel="noreferrer">
                        {/* Private and shown once: nothing to optimise. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={photoNames[photo.kind] ?? photo.kind}
                          className="w-full rounded-xl bg-muted"
                        />
                      </a>
                      <p className="mt-2 text-sm font-medium">
                        {photoNames[photo.kind] ?? photo.kind}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          <Panel
            title="Their listing"
            action={
              <Pill tone={home.status === "published" ? "good" : "neutral"}>
                {home.hidden
                  ? "Hidden by us"
                  : home.status === "published"
                    ? "Public"
                    : "Not public"}
              </Pill>
            }
          >
            {home.photos.length === 0 ? (
              <p className="text-muted-foreground">No photos.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {home.photos.map((url, index) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Photo ${index + 1}`}
                        loading="lazy"
                        className="aspect-[4/3] w-full rounded-lg object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 break-words whitespace-pre-line">
              {home.description}
            </p>
          </Panel>
        </div>

        <div className="space-y-6 lg:sticky lg:top-24">
          <Panel title="Where and who">
            <dl className="divide-y">
              <Fact label="Address">
                {[
                  home.streetAddress,
                  home.city,
                  countryName(home.countryCode, "en"),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Fact>
              <Fact label="Phone's location">
                {distanceText(check.distanceM)}
              </Fact>
              <Fact label="Owner">
                <Link
                  href={`/admin/members/${owner.id}`}
                  className="underline underline-offset-2"
                >
                  {owner.name}
                </Link>
              </Fact>
              <Fact label="Their ID">
                {owner.idVerified ? "Verified" : "Not verified"}
              </Fact>
            </dl>
            {check.distanceM !== null && check.distanceM > FAR_METRES && (
              <p className="mt-3 flex gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm">
                <TriangleAlert className="size-4 shrink-0" aria-hidden />
                Their phone was far from the pin. The pin may be wrong, or the
                photos were sent from somewhere else.
              </p>
            )}
            {nearby.length > 0 && (
              <div className="mt-3 rounded-xl bg-warning-soft px-4 py-3 text-sm">
                <p>
                  Verified homes at almost the same place. Fine for neighbours,
                  not for the same home listed twice:
                </p>
                <ul className="mt-1.5 list-disc pl-5">
                  {nearby.map((one) => (
                    <li key={one.id}>
                      <Link
                        href={`/admin/members/${one.ownerId}`}
                        className="underline underline-offset-2"
                      >
                        {one.title}, {one.ownerName}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          <Panel title={waiting ? "Your answer" : outcomes[check.status]}>
            {waiting ? (
              <>
                <ul className="mb-5 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  <li>The code is right in both photos.</li>
                  <li>The room is one from the listing.</li>
                  <li>The door fits the address, as far as you can tell.</li>
                </ul>
                <AnswerForm
                  id={check.id}
                  answer={answerHomeCheck}
                  yes="Verify the home"
                  no="Don't verify"
                  hint="Say what was missing, so they can send better photos."
                />
                <p className="mt-4 text-sm text-muted-foreground">
                  Either way the photos are deleted at once.
                </p>
              </>
            ) : (
              <>
                {check.decidedAt && (
                  <p className="text-sm text-muted-foreground">
                    {dates.ago(check.decidedAt)}. The photos are deleted.
                  </p>
                )}
                {check.reason && (
                  <p className="mt-2 break-words whitespace-pre-line">
                    {check.reason}
                  </p>
                )}
              </>
            )}
          </Panel>

          {earlier.length > 0 && (
            <Panel title="Earlier answers">
              <ul className="space-y-3 text-sm">
                {earlier.map((one) => (
                  <li key={one.decidedAt.toISOString()}>
                    <p className="font-medium">
                      {outcomes[one.status]}, {dates.ago(one.decidedAt)}
                    </p>
                    {one.reason && (
                      <p className="break-words text-muted-foreground">
                        {one.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </main>
  );
}
