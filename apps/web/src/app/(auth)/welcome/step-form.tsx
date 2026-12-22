"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { FormError } from "@/components/auth/fields";
import { useActionFailed } from "@/lib/use-action-failed";
import { saveIntroduction, type ProfileField } from "@/modules/account";

/** Saves one step and moves on, or lets the member skip it. */
export function StepForm({
  to,
  back,
  read,
  children,
}: {
  to: string;
  back?: string;
  /** What to save, read when the member presses Continue. */
  read: (form: FormData) => Partial<Record<ProfileField, string>>;
  children: React.ReactNode;
}) {
  const t = useTranslations("welcome");
  const actionFailed = useActionFailed();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  return (
    <form
      className="mt-8"
      onSubmit={(event) => {
        event.preventDefault();
        const changes = read(new FormData(event.currentTarget));
        setError(null);
        start(async () => {
          const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
          const result = await saveIntroduction(changes, zone).catch(
            actionFailed,
          );
          if (result.ok) router.push(to);
          else {
            setError(result.error);
          }
        });
      }}
    >
      <div className="space-y-5">{children}</div>
      {error && (
        <div className="mt-5">
          <FormError>{error}</FormError>
        </div>
      )}
      <div className="mt-8 flex items-center gap-2">
        {back && (
          <Link
            href={back}
            className={actionClass("outline", "h-12 px-5 text-base")}
          >
            {t("back")}
          </Link>
        )}
        <button
          type="submit"
          disabled={saving}
          className={actionClass("primary", "h-12 px-7 text-base")}
        >
          {saving ? t("saving") : t("continue")}
        </button>
        <Link
          href={to}
          className={actionClass(
            "ghost",
            "ml-auto h-12 text-base text-muted-foreground",
          )}
        >
          {t("skip")}
        </Link>
      </div>
    </form>
  );
}
