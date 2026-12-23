"use client";

import { useTranslations } from "next-intl";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { useEffect } from "react";
import { cn } from "cn";

const REFRESH_MS = 30_000;

/**
 * The inbox beside the open conversation. Phones have room for one of
 * them: the list first, then the conversation over the whole screen.
 */
export function MessagesFrame({
  inbox,
  children,
}: {
  inbox: React.ReactNode;
  children: React.ReactNode;
}) {
  const open = useSelectedLayoutSegment() !== null;
  const router = useRouter();
  const t = useTranslations("messages");

  // Keeps the list and the counts current while the window is in view.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  return (
    <div className="mx-auto w-full max-w-[90rem] md:grid md:h-[calc(100dvh-4rem-1px)] md:grid-cols-[320px_minmax(0,1fr)] lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside
        aria-label={t("list")}
        className={cn(
          "min-h-0 md:block md:overflow-y-auto md:border-r",
          open && "hidden",
        )}
      >
        {inbox}
      </aside>
      <div
        className={cn(
          "min-h-0 min-w-0",
          open
            ? "fixed inset-x-0 top-16 bottom-0 z-30 bg-background md:static md:z-auto"
            : "hidden md:block",
        )}
      >
        {children}
      </div>
    </div>
  );
}
