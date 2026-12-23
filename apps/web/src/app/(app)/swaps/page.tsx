import { Check, Clock, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { PurchaseNews } from "@/components/account/purchase";
import { Avatar } from "@/components/app/avatar";
import { SwapPair } from "@/components/app/swap-pair";
import { SwapActions, SwapChip, SwapFacts } from "@/components/app/swap-parts";
import { HomeCover } from "@/components/brand/home-cover";
import { datesIn } from "@/lib/dates";
import { requireMember } from "@/modules/auth/server";
import { getPurchase } from "@/modules/billing/server";
import { coverFor } from "@/modules/search";
import {
  listClosedSwaps,
  listCurrentSwaps,
  type Swap,
} from "@/modules/swaps/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("swaps");
  return { title: `${t("metaTitle")} · Swapyx` };
}

function Stepper({ swap }: { swap: Swap }) {
  const t = useTranslations("swaps");
  const steps = [t("stepRequested"), t("stepConfirmed"), t("stepStay")];
  const current = swap.status === "requested" ? 0 : swap.started ? 2 : 1;
  return (
    <ol className="flex items-center gap-2" aria-label={t("progress")}>
      {steps.map((step, index) => {
        const done = index <= current;
        return (
          <li
            key={step}
            className="flex flex-1 items-center gap-2 last:flex-none"
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                done
                  ? "bg-primary text-white"
                  : "bg-secondary text-muted-foreground",
              )}
              aria-hidden
            >
              {index < current ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span
              className={cn(
                "text-xs font-medium",
                !done && "text-muted-foreground",
              )}
            >
              {step}
              {done && <span className="sr-only">, {t("done")}</span>}
            </span>
            {index < steps.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "h-0.5 flex-1 rounded-full",
                  index < current ? "bg-primary" : "bg-secondary",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function titleOf(
  { status, myStay, theirStay, other: { name }, started }: Swap,
  t: ReturnType<typeof useTranslations<"swaps">>,
): string {
  if (status === "requested" && theirStay && !myStay) {
    return t("wantsToStay", { name, city: theirStay.city });
  }
  if (myStay && theirStay) return t("swapWith", { name, city: myStay.city });
  if (myStay) return t("yourStay", { city: myStay.city });
  return t(started ? "isStaying" : "willStay", { name });
}

function SwapCard({ swap }: { swap: Swap }) {
  const { myStay, theirStay, other } = swap;
  const only = myStay ?? theirStay;
  const t = useTranslations("swaps");
  const dates = datesIn(useLocale());

  return (
    <article className="grid gap-5 rounded-2xl bg-card p-4 shadow-card sm:p-5 md:grid-cols-[minmax(0,300px)_1fr]">
      {myStay && theirStay ? (
        <Link href={`/homes/${myStay.listingId}`} aria-label={myStay.title}>
          <SwapPair
            mine={{
              city: theirStay.city,
              cover: coverFor(theirStay.listingId, theirStay.photoUrl),
            }}
            theirs={{
              city: myStay.city,
              cover: coverFor(myStay.listingId, myStay.photoUrl),
            }}
            size="sm"
          />
        </Link>
      ) : only ? (
        <Link
          href={`/homes/${only.listingId}`}
          aria-label={only.title}
          className="relative block self-start"
        >
          <HomeCover
            scene={coverFor(only.listingId, only.photoUrl)}
            className={cn(
              "aspect-[16/9] w-full rounded-xl ring-2 md:aspect-[8/5]",
              myStay ? "ring-accent" : "ring-primary",
            )}
          />
          <span
            className={cn(
              "absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-semibold",
              myStay ? "bg-accent text-ink" : "bg-primary text-white",
            )}
          >
            {t(myStay ? "theirs" : "yours")} · {only.city.split("-")[0]}
          </span>
        </Link>
      ) : null}
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <SwapChip swap={swap} />
          {swap.status === "requested" && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden />
              {t("expires", { when: dates.timeLeft(swap.expiresAt) })}
            </span>
          )}
        </div>
        <h3 className="mt-2 font-display text-xl font-semibold">
          {titleOf(swap, t)}
        </h3>
        <div className="mt-2">
          <SwapFacts swap={swap} />
        </div>
        {swap.lastMessage && (
          <Link
            href={`/messages/${swap.conversationId}`}
            className="mt-3 flex gap-3 rounded-xl bg-secondary/60 p-3 transition hover:bg-secondary"
          >
            {!swap.lastMessage.mine && (
              <Avatar
                photo={other.photo}
                initials={other.initials}
                tone={other.tone}
                className="size-8 text-xs"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {swap.lastMessage.mine ? t("you") : other.name} ·{" "}
                {dates.ago(swap.lastMessage.sentAt)}
              </p>
              <p className="mt-0.5 line-clamp-3 text-sm leading-relaxed break-words">
                {swap.lastMessage.body}
              </p>
            </div>
          </Link>
        )}
        <div className="mt-4">
          <Stepper swap={swap} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <SwapActions swap={swap} />
          <Link
            href={`/messages/${swap.conversationId}`}
            className={actionClass(
              swap.status === "requested" ? "ghost" : "outline",
              "self-start py-2.5",
            )}
          >
            <MessageCircle className="size-4" aria-hidden />
            {t("message", { name: other.name })}
          </Link>
        </div>
      </div>
    </article>
  );
}

export default async function SwapsPage({ searchParams }: PageProps<"/swaps">) {
  const member = await requireMember("/swaps");
  const { checkout } = await searchParams;
  const t = await getTranslations("swaps");
  const dates = datesIn(await getLocale());
  // First, so that a stay just paid for shows as confirmed below.
  const purchase =
    typeof checkout === "string"
      ? await getPurchase(member.id, checkout)
      : null;
  const [current, closed] = await Promise.all([
    listCurrentSwaps(member.id),
    listClosedSwaps(member.id),
  ]);
  const groups = [
    {
      title: t("needsAnswer"),
      items: current.filter((s) => s.myTurn),
    },
    {
      title: t("happeningNow"),
      items: current.filter((s) => s.status === "confirmed" && s.started),
    },
    {
      title: t("comingUp"),
      items: current.filter((s) => s.status === "confirmed" && !s.started),
    },
    {
      title: t("waitingAnswer"),
      items: current.filter((s) => s.status === "requested" && !s.myTurn),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <main className="mx-auto w-full max-w-5xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        {t("metaTitle")}
      </h1>
      <p className="mt-2 text-lg text-muted-foreground">
        {t.rich("intro", {
          link: (words) => (
            <Link
              href="/account/history"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {words}
            </Link>
          ),
        })}
      </p>

      {typeof checkout === "string" && (
        <div className="mt-6">
          <PurchaseNews
            status={purchase?.status}
            paid={t(purchase?.refundDueAt ? "refunded" : "paid")}
          />
        </div>
      )}

      {groups.length === 0 && (
        <div className="mt-10 rounded-2xl border border-dashed bg-card px-5 py-12 text-center">
          <p className="font-display text-xl font-semibold">
            {t("emptyTitle")}
          </p>
          <p className="mt-1 text-muted-foreground">{t("emptyBody")}</p>
          <Link
            href="/explore"
            className={actionClass("primary", "mt-5 px-5 py-2.5")}
          >
            {t("explore")}
          </Link>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.title} className="mt-10">
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            {group.title}
            <span className="rounded-full bg-secondary px-2 py-0.5 text-sm font-semibold">
              {group.items.length}
            </span>
          </h2>
          <ul className="mt-4 space-y-4">
            {group.items.map((swap) => (
              <li key={swap.id}>
                <SwapCard swap={swap} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {closed.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold tracking-tight">{t("notAhead")}</h2>
          <ul className="mt-4 divide-y rounded-2xl bg-card px-4 shadow-card sm:px-5">
            {closed.map((swap) => {
              const stay = swap.myStay ?? swap.theirStay;
              return (
                <li key={swap.id} className="flex items-center gap-3 py-3.5">
                  <Avatar
                    photo={swap.other.photo}
                    initials={swap.other.initials}
                    tone={swap.other.tone}
                    className="size-9 text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {swap.other.name}
                      {stay && `, ${stay.city}`}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {stay && dates.stay(stay.checkIn, stay.checkOut)}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold">
                      {swap.status !== "requested" &&
                        swap.status !== "confirmed" &&
                        t(swap.status)}
                    </p>
                    <p className="text-muted-foreground">
                      {dates.date(
                        swap.status === "expired"
                          ? swap.expiresAt
                          : swap.updatedAt,
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
