import { BONUS_POINTS, ownHomeCheck } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { HOME_CHECK_CODE_DAYS } from "@swapyx/validation";
import { ChevronLeft, CircleCheck, Gift, Hourglass } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { actionClass, Panel } from "@/components/account/ui";
import { ActionButton } from "@/components/app/action-button";
import { CheckForm } from "@/components/hosting/check-form";
import { editorPath, startCheck, withdrawCheck } from "@/modules/hosting";
import { getEditor } from "@/modules/hosting/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("homeCheck");
  return { title: `${t("title")} · Swapyx` };
}

export default async function VerifyHomePage({
  params,
}: PageProps<"/homes/[id]/edit/verify">) {
  const { id } = await params;
  const { home, blockers } = await getEditor(id);
  const t = await getTranslations("homeCheck");
  const editor = await getTranslations("editor");
  const { state, code, reason, bonusLeft } = await ownHomeCheck(
    getDb(),
    home.id,
  );
  const failed = state === "rejected" || state === "revoked";

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={editorPath(home.id)}
          className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground md:hidden"
        >
          <ChevronLeft className="size-4" aria-hidden /> {editor("overview")}
        </Link>
        <h2 className="text-3xl font-bold tracking-[-0.025em]">{t("title")}</h2>
        <p className="mt-2 max-w-[60ch] text-muted-foreground">{t("intro")}</p>
      </div>

      {bonusLeft && state !== "verified" && (
        <p className="flex items-start gap-3 rounded-2xl bg-accent-soft px-5 py-4 font-medium">
          <Gift className="mt-0.5 size-5 shrink-0" aria-hidden />
          {t("bonus", { points: BONUS_POINTS })}
        </p>
      )}

      {state === "verified" && (
        <Panel>
          <CircleCheck className="size-8 text-success" aria-hidden />
          <h3 className="mt-3 font-display text-xl font-semibold">
            {t("verifiedTitle")}
          </h3>
          <p className="mt-1 max-w-[60ch] text-muted-foreground">
            {t("verifiedBody")}
          </p>
        </Panel>
      )}

      {state === "submitted" && (
        <Panel>
          <Hourglass className="size-8 text-primary" aria-hidden />
          <h3 className="mt-3 font-display text-xl font-semibold">
            {t("waitingTitle")}
          </h3>
          <p className="mt-1 max-w-[60ch] text-muted-foreground">
            {t("waitingBody")}
          </p>
          <div className="mt-5">
            <ActionButton
              action={withdrawCheck.bind(null, home.id)}
              className={actionClass()}
            >
              {t("withdraw")}
            </ActionButton>
          </div>
        </Panel>
      )}

      {failed && (
        <Panel
          title={t(state === "rejected" ? "rejectedTitle" : "revokedTitle")}
        >
          <p className="text-sm font-semibold">{t("teamWrote")}</p>
          <p className="mt-1 break-words whitespace-pre-line">{reason}</p>
        </Panel>
      )}

      {state === "started" && code && (
        <CheckForm
          listingId={home.id}
          code={code}
          codeDays={HOME_CHECK_CODE_DAYS}
        />
      )}

      {(state === "none" || failed) && (
        <Panel>
          <ol className="space-y-3">
            {([t("how1"), t("how2"), t("how3")] as const).map((step, index) => (
              <li key={step} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary"
                >
                  {index + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-6">
            {blockers.length > 0 ? (
              <>
                <p className="mb-3 text-muted-foreground">{t("finishFirst")}</p>
                <Link
                  href={editorPath(home.id)}
                  className={actionClass("primary", "h-11 px-5")}
                >
                  {t("finishLink")}
                </Link>
              </>
            ) : (
              <>
                <ActionButton
                  action={startCheck.bind(null, home.id)}
                  className={actionClass("primary", "h-11 px-5")}
                >
                  {t(failed ? "again" : "start")}
                </ActionButton>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t("phone")}
                </p>
              </>
            )}
          </div>
        </Panel>
      )}

      {state !== "verified" && (
        <p className="px-1 text-sm text-muted-foreground">
          {t("privacy")}{" "}
          <Link
            href="/legal/privacy#home-check"
            className="font-medium text-foreground underline underline-offset-2"
          >
            {t("privacyLink")}
          </Link>
        </p>
      )}
    </div>
  );
}
