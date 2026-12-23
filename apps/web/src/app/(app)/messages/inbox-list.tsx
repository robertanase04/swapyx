import { MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { chipOf } from "@/components/app/swap-parts";
import { datesIn } from "@/lib/dates";
import type { InboxEntry } from "@/modules/messages/server";
import { InboxLink } from "./inbox-link";

function Entry({ entry }: { entry: InboxEntry }) {
  const { swap, unread } = entry;
  const stay = swap.myStay ?? swap.theirStay;
  const t = useTranslations("messages");
  const dates = datesIn(useLocale());
  const chip = chipOf(swap, useTranslations("swaps"));
  return (
    <InboxLink conversationId={entry.conversationId}>
      <Avatar
        photo={swap.other.photo}
        initials={swap.other.initials}
        tone={swap.other.tone}
        className="size-11"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "truncate",
              unread > 0 ? "font-bold" : "font-semibold",
            )}
          >
            {swap.other.name}
          </span>
          {entry.lastAt && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {dates.agoShort(entry.lastAt)}
            </span>
          )}
        </span>
        {stay && (
          <span className="block truncate text-xs text-muted-foreground">
            {stay.city}, {dates.stay(stay.checkIn, stay.checkOut)}
          </span>
        )}
        <span className="mt-1 flex items-center gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-sm",
              unread > 0
                ? "font-semibold text-foreground"
                : "text-muted-foreground",
            )}
          >
            {entry.previewMine
              ? t("you", { text: entry.preview })
              : entry.preview}
          </span>
          {unread > 0 && (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-ink tabular-nums">
              {unread}
              <span className="sr-only"> {t("unread")}</span>
            </span>
          )}
        </span>
        {swap.status === "requested" && (
          <span
            className={cn(
              "mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
              chip.className,
            )}
          >
            {chip.label}
          </span>
        )}
      </span>
    </InboxLink>
  );
}

export function InboxList({ entries }: { entries: InboxEntry[] }) {
  const t = useTranslations("messages");
  const tSwaps = useTranslations("swaps");
  return (
    <div className="px-3 pt-6 pb-6">
      <h1 className="px-3 text-3xl font-bold tracking-[-0.03em]">
        {t("metaTitle")}
      </h1>
      {entries.length === 0 ? (
        <div className="mx-3 mt-6 rounded-2xl border border-dashed bg-card px-5 py-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <MessageCircle className="size-6" aria-hidden />
          </span>
          <p className="mt-3 font-display text-xl font-semibold">
            {t("emptyTitle")}
          </p>
          <p className="mt-1 text-muted-foreground">{t("emptyBody")}</p>
          <Link
            href="/explore"
            className={actionClass("primary", "mt-5 px-5 py-2.5")}
          >
            {tSwaps("explore")}
          </Link>
        </div>
      ) : (
        <ul className="mt-4 space-y-1">
          {entries.map((entry) => (
            <li key={entry.conversationId}>
              <Entry entry={entry} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
