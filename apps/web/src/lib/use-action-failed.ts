import { useTranslations } from "next-intl";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useCallback } from "react";

/**
 * actionFailed in the member's language, for `.catch()` on a server action
 * in the browser. See lib/action-failed.ts for why a reload may be needed.
 */
export function useActionFailed() {
  const t = useTranslations("errors");
  return useCallback(
    (error: unknown): { ok: false; error: string } => ({
      ok: false,
      error: unstable_isUnrecognizedActionError(error)
        ? t("updated")
        : t("connection"),
    }),
    [t],
  );
}
