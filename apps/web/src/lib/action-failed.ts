import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * For `.catch()` on a server action in the browser: why no answer came. A
 * page that stays open while a new version of the site goes live calls
 * actions that no longer exist, and only a reload helps.
 */
export function actionFailed(error: unknown): { ok: false; error: string } {
  return {
    ok: false,
    error: unstable_isUnrecognizedActionError(error)
      ? "Swapyx was just updated. Reload the page and try again."
      : "Check your connection and try again.",
  };
}
