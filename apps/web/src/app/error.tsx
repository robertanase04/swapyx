"use client";

import * as Sentry from "@sentry/nextjs";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect } from "react";
import { Wordmark } from "@/components/landing/wordmark";
import { Button } from "@/components/ui/button";

/** Shown in place of a page that broke. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const t = useTranslations("broken");
  const nav = useTranslations("nav");
  useEffect(() => {
    // One with a digest comes from the server, which has reported it already.
    if (error instanceof Error && "digest" in error) return;
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="flex min-h-dvh flex-col px-5 py-5 sm:px-8">
      <Link href="/explore" aria-label={nav("home")} className="self-start">
        <Wordmark />
      </Link>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 py-12">
        <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("body")}</p>
        <Button onClick={() => retry()} className="self-start">
          {t("retry")}
        </Button>
      </main>
    </div>
  );
}
