import {
  ArrowLeft,
  ChevronDown,
  Clock,
  Flag,
  MapPin,
  Phone,
} from "lucide-react";
import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import { Avatar } from "@/components/app/avatar";
import { SwapPair } from "@/components/app/swap-pair";
import { SwapActions, SwapChip, SwapFacts } from "@/components/app/swap-parts";
import { HomeCover } from "@/components/brand/home-cover";
import { datesIn } from "@/lib/dates";
import { requireMember } from "@/modules/auth/server";
import {
  getContactsFor,
  getConversationSwap,
  getThreadPage,
} from "@/modules/messages/server";
import { coverFor } from "@/modules/search";
import type { Swap } from "@/modules/swaps/server";
import { Conversation } from "./conversation";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: `${t("metaTitle")} · Swapyx` };
}

type Contacts = Awaited<ReturnType<typeof getContactsFor>>;

/** The swap the conversation is about, with everything to do about it. */
function SwapPanel({
  swap,
  contacts,
  conversationId,
}: {
  swap: Swap;
  contacts: Contacts;
  conversationId: string;
}) {
  const { myStay, theirStay } = swap;
  const only = myStay ?? theirStay;
  const t = useTranslations("messages");
  const tSwaps = useTranslations("swaps");
  const dates = datesIn(useLocale());
  return (
    <div className="space-y-4">
      {myStay && theirStay ? (
        <SwapPair
          mine={{ city: theirStay.city, cover: coverFor(theirStay.listingId) }}
          theirs={{ city: myStay.city, cover: coverFor(myStay.listingId) }}
          size="sm"
        />
      ) : only ? (
        <HomeCover
          scene={coverFor(only.listingId)}
          className={cn(
            "aspect-[16/9] w-full rounded-xl ring-2",
            myStay ? "ring-accent" : "ring-primary",
          )}
        />
      ) : null}
      {only && (
        <Link
          href={`/homes/${only.listingId}`}
          className="block font-display text-lg leading-snug font-semibold underline-offset-4 hover:underline"
        >
          {only.title}
        </Link>
      )}
      <SwapFacts swap={swap} />
      {swap.status === "requested" && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-4" aria-hidden />
          {tSwaps("expires", { when: dates.timeLeft(swap.expiresAt) })}
        </p>
      )}
      <SwapActions swap={swap} />
      {contacts && (contacts.phone || contacts.addresses.length > 0) && (
        <dl className="space-y-3 rounded-xl bg-success-soft/60 p-4 text-sm">
          {contacts.addresses.map((home) => (
            <div key={home.listingId} className="flex gap-2">
              <MapPin
                className="mt-0.5 size-4 shrink-0 text-success"
                aria-hidden
              />
              <div>
                <dt className="font-semibold">{t("address")}</dt>
                <dd>
                  {home.streetAddress ??
                    t("noAddress", { name: swap.other.name })}
                </dd>
              </div>
            </div>
          ))}
          {contacts.phone && (
            <div className="flex gap-2">
              <Phone
                className="mt-0.5 size-4 shrink-0 text-success"
                aria-hidden
              />
              <div>
                <dt className="font-semibold">
                  {t("phone", { name: swap.other.name })}
                </dt>
                <dd>
                  <a
                    href={`tel:${contacts.phone.replace(/[^\d+]/g, "")}`}
                    className="underline-offset-2 hover:underline"
                  >
                    {contacts.phone}
                  </a>
                </dd>
              </div>
            </div>
          )}
        </dl>
      )}
      <Link
        href={`/legal/report?conversation=${conversationId}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        <Flag className="size-3.5" aria-hidden />{" "}
        {t("report", { name: swap.other.name })}
      </Link>
    </div>
  );
}

export default async function ConversationPage({
  params,
}: PageProps<"/messages/[id]">) {
  const { id } = await params;
  const member = await requireMember(`/messages/${id}`);
  const swap = UUID.test(id) ? await getConversationSwap(member.id, id) : null;
  if (!swap) notFound();
  const [page, contacts] = await Promise.all([
    getThreadPage({ conversationId: id, viewerId: member.id }),
    getContactsFor(member.id, swap),
  ]);
  const stay = swap.myStay ?? swap.theirStay;
  const t = await getTranslations("messages");
  const dates = datesIn(await getLocale());

  return (
    <main className="flex h-full min-h-0 flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b bg-card/70 px-3 py-3 sm:px-5">
          <Link
            href="/messages"
            aria-label={t("all")}
            className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-secondary md:hidden"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <h1 className="min-w-0 flex-1 text-lg font-semibold">
            <Link
              href={`/members/${swap.other.id}`}
              className="flex items-center gap-3 underline-offset-4 hover:underline"
            >
              <Avatar
                photo={swap.other.photo}
                initials={swap.other.initials}
                tone={swap.other.tone}
              />
              <span className="min-w-0 truncate">{swap.other.name}</span>
            </Link>
          </h1>
          <SwapChip swap={swap} />
        </header>

        {/* Below xl the swap folds into a bar over the messages. */}
        <details className="group border-b bg-card/70 xl:hidden">
          <summary
            className={cn(
              "flex cursor-pointer list-none items-center gap-2 px-5 py-2.5 text-sm [&::-webkit-details-marker]:hidden",
              swap.myTurn && "bg-accent-soft",
            )}
          >
            <span className="min-w-0 flex-1 truncate">
              {stay && (
                <>
                  <span className="font-semibold">{stay.city}</span>,{" "}
                  {dates.stay(stay.checkIn, stay.checkOut)}
                </>
              )}
            </span>
            <span className="font-semibold text-primary group-open:hidden">
              {t(swap.myTurn ? "answer" : "details")}
            </span>
            <ChevronDown
              className="size-4 text-primary transition group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="max-h-[60dvh] overflow-y-auto px-5 pt-3 pb-5">
            <div className="mx-auto max-w-md">
              <SwapPanel swap={swap} contacts={contacts} conversationId={id} />
            </div>
          </div>
        </details>

        <Conversation
          key={id}
          conversationId={id}
          initial={page}
          other={swap.other}
          contactsOpen={contacts !== null}
        />
      </div>

      <aside
        aria-label={t("aboutSwap")}
        className="hidden min-h-0 overflow-y-auto border-l p-5 xl:block"
      >
        <SwapPanel swap={swap} contacts={contacts} conversationId={id} />
      </aside>
    </main>
  );
}
