import { CalendarDays, Check, Circle, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Pill, actionClass } from "@/components/account/ui";
import { WifiBadge } from "@/components/app/wifi-badge";
import { HomeCover } from "@/components/brand/home-cover";
import type { getOwnHomes } from "@/modules/account/server";
import { editorPath } from "@/modules/hosting";
import { coverFor } from "@/modules/search";

/** What a home's status says, and why it is paused if we did that. */
export function HomeStatusPill({
  status,
  hiddenByMembership,
  hiddenByUs,
  className,
}: {
  status: "draft" | "published" | "paused" | "archived";
  hiddenByMembership: boolean;
  hiddenByUs: boolean;
  className?: string;
}) {
  const t = useTranslations("homePanel");
  return (
    <Pill
      tone={status === "published" ? "good" : "neutral"}
      className={className}
    >
      {t(hiddenByUs ? "hiddenByUs" : hiddenByMembership ? "hidden" : status)}
    </Pill>
  );
}

type Home = Awaited<ReturnType<typeof getOwnHomes>>[number];

/** A member's own home, with the ways to work on it. */
export function HomePanel({ home }: { home: Home }) {
  const t = useTranslations("homePanel");
  const publishing = useTranslations("publishing");
  const listing = useTranslations("listing");
  const checklist = [
    { label: t("photos"), done: home.photo_url !== null },
    { label: t("wifiTest"), done: home.wifi_tested_at !== null },
    { label: t("workspace"), done: Boolean(home.workspace_note) },
    { label: t("rules"), done: home.house_rules.length > 0 },
  ];
  const done = checklist.filter((item) => item.done).length;

  return (
    <section
      aria-labelledby={`home-${home.id}`}
      className="overflow-hidden rounded-2xl bg-card shadow-card"
    >
      <HomeCover
        scene={coverFor(home.id, home.photo_url)}
        className="aspect-[16/9] w-full"
      />
      <div className="p-5 sm:p-6">
        <HomeStatusPill
          status={home.status}
          hiddenByMembership={home.membership_paused_at !== null}
          hiddenByUs={home.moderation_hidden_at !== null}
        />
        <h2
          id={`home-${home.id}`}
          className="mt-2 font-display text-2xl font-semibold"
        >
          {home.title || publishing("yourHomeIn", { city: home.city })}
        </h2>
        <p className="mt-1 text-muted-foreground">
          {[home.neighborhood, home.city].filter(Boolean).join(", ")}
        </p>
        {home.status !== "draft" && (
          <div className="mt-4 flex flex-wrap gap-2">
            {home.wifi_mbps !== null && <WifiBadge mbps={home.wifi_mbps} />}
            {home.accepts_points && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">
                {listing("pointsPerNight", { points: home.points_per_night })}
              </span>
            )}
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href={editorPath(home.id)}
            className={actionClass(
              home.status === "draft" ? "primary" : "outline",
            )}
          >
            <Pencil className="size-4" aria-hidden />
            {t(home.status === "draft" ? "finish" : "edit")}
          </Link>
          <Link
            href={editorPath(home.id, "calendar")}
            className={actionClass()}
          >
            <CalendarDays className="size-4" aria-hidden /> {t("calendar")}
          </Link>
          {home.membership_paused_at !== null && (
            <Link href="/account/membership" className={actionClass("primary")}>
              {t("publicAgain")}
            </Link>
          )}
          {home.status === "published" && (
            <Link href={`/homes/${home.id}`} className={actionClass()}>
              {t("see")}
            </Link>
          )}
        </div>
        {home.status !== "draft" && done < checklist.length && (
          <div className="mt-6 rounded-xl bg-secondary/60 p-4">
            <div className="flex items-center justify-between text-sm">
              <p className="font-semibold">{t("lookFor")}</p>
              <p className="text-muted-foreground">
                {t("progress", { done, total: checklist.length })}
              </p>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {checklist.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center gap-2 text-sm"
                >
                  {item.done ? (
                    <Check className="size-4 text-success" aria-hidden />
                  ) : (
                    <Circle className="size-4 text-accent" aria-hidden />
                  )}
                  {item.label}
                  <span className="sr-only">
                    {t(item.done ? "itemDone" : "itemTodo")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/** Where a first home goes, or the way to one more. */
export function AddHome({ first }: { first: boolean }) {
  const t = useTranslations("homePanel");
  const editor = useTranslations("editor");
  if (!first) {
    return (
      <Link
        href="/homes/new"
        className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-input/50 px-5 py-5 font-semibold text-muted-foreground transition hover:border-primary hover:bg-card hover:text-primary"
      >
        <Plus className="size-5" aria-hidden /> {t("another")}
      </Link>
    );
  }
  return (
    <section className="overflow-hidden rounded-2xl bg-card shadow-card">
      <HomeCover
        scene={coverFor("first-home")}
        className="aspect-[16/7] w-full"
      />
      <div className="px-5 py-8 text-center sm:px-8">
        <h2 className="font-display text-2xl font-semibold">
          {t("firstTitle")}
        </h2>
        <p className="mx-auto mt-2 max-w-[44ch] text-muted-foreground">
          {t("firstBody")}
        </p>
        <Link
          href="/homes/new"
          className={actionClass("primary", "mt-5 h-12 px-6 text-base")}
        >
          {editor("newTitle")}
        </Link>
      </div>
    </section>
  );
}
