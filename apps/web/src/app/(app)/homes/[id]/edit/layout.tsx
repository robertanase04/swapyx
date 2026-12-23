import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pill, actionClass } from "@/components/account/ui";
import { EditorSidebar } from "@/components/hosting/editor-nav";
import { homeStatusLabel } from "@/components/hosting/home-panel";
import { getEditor } from "@/modules/hosting/server";

export const metadata: Metadata = { title: "Edit your home · Swapyx" };

export default async function EditorLayout({
  children,
  params,
}: LayoutProps<"/homes/[id]/edit">) {
  const { id } = await params;
  const { home, progress } = await getEditor(id);
  return (
    <div className="mx-auto w-full max-w-7xl px-5 pt-6 pb-16 sm:px-8 lg:pt-8">
      <Link
        href="/account/homes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Your homes
      </Link>
      <div className="mt-3 flex items-center justify-between gap-4 border-b pb-6">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">
            {home.title || `Your home in ${home.city}`}
          </h1>
          <Pill
            tone={home.status === "published" ? "good" : "neutral"}
            className="mt-1.5"
          >
            {homeStatusLabel(
              home.status,
              home.membershipPausedAt !== null,
              home.moderationHiddenAt !== null,
            )}
          </Pill>
        </div>
        <Link
          href={`/homes/${home.id}`}
          className={actionClass("outline", "shrink-0")}
        >
          {home.status === "published" ? "See its page" : "Preview"}
        </Link>
      </div>
      <div className="mt-8 grid gap-10 md:grid-cols-[230px_1fr] lg:gap-14">
        <EditorSidebar listingId={home.id} progress={progress} />
        <main className="max-w-3xl min-w-0">{children}</main>
      </div>
    </div>
  );
}
