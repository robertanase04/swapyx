import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { actionClass } from "@/components/account/ui";
import { EditorSidebar } from "@/components/hosting/editor-nav";
import { HomeStatusPill } from "@/components/hosting/home-panel";
import { getEditor } from "@/modules/hosting/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: `${t("metaTitle")} · Swapyx` };
}

export default async function EditorLayout({
  children,
  params,
}: LayoutProps<"/homes/[id]/edit">) {
  const { id } = await params;
  const { home, progress } = await getEditor(id);
  const t = await getTranslations("editor");
  const sections = await getTranslations("account");
  const publishing = await getTranslations("publishing");
  return (
    <div className="mx-auto w-full max-w-7xl px-5 pt-6 pb-16 sm:px-8 lg:pt-8">
      <Link
        href="/account/homes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> {sections("homes")}
      </Link>
      <div className="mt-3 flex items-center justify-between gap-4 border-b pb-6">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">
            {home.title || publishing("yourHomeIn", { city: home.city })}
          </h1>
          <HomeStatusPill
            status={home.status}
            hiddenByMembership={home.membershipPausedAt !== null}
            className="mt-1.5"
            hiddenByUs={home.moderationHiddenAt !== null}
          />
        </div>
        <Link
          href={`/homes/${home.id}`}
          className={actionClass("outline", "shrink-0")}
        >
          {t(home.status === "published" ? "seePage" : "preview")}
        </Link>
      </div>
      <div className="mt-8 grid gap-10 md:grid-cols-[230px_1fr] lg:gap-14">
        <EditorSidebar listingId={home.id} progress={progress} />
        <main className="max-w-3xl min-w-0">{children}</main>
      </div>
    </div>
  );
}
