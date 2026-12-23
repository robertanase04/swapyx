import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { StartForm } from "@/components/hosting/start-form";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: `${t("newTitle")} · Swapyx` };
}

export default async function NewHomePage() {
  await requireMember("/homes/new");
  const t = await getTranslations("editor");
  const sections = await getTranslations("account");
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <Link
        href="/account/homes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> {sections("homes")}
      </Link>
      <h1 className="mt-4 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        {t("newTitle")}
      </h1>
      <p className="mt-3 mb-10 max-w-[52ch] text-lg text-muted-foreground">
        {t("newIntro")}
      </p>
      <StartForm />
    </main>
  );
}
