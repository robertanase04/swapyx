"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { localizedPath } from "@/i18n/public-pages";
import { useUrlLocale } from "@/i18n/site-link";

/** The phone's own share sheet where there is one, otherwise copies the link. */
export function ShareSwapyx() {
  const t = useTranslations("waitlist");
  const urlLocale = useUrlLocale();
  const [message, setMessage] = useState("");

  async function share() {
    const { origin } = window.location;
    const url = urlLocale ? origin + localizedPath(urlLocale, "/") : origin;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Swapyx",
          text: t("shareText"),
          url,
        });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a failure.
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage(t("linkCopied"));
    } catch {
      setMessage(t("copyLink", { url }));
    }
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-4">
      <Button type="button" onClick={share} className="h-12 px-6 text-base">
        {t("share")}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
