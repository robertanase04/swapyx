import type { getTranslations } from "next-intl/server";

type SecurityTexts = Awaited<ReturnType<typeof getTranslations<"security">>>;

/** "Chrome on macOS" from a browser's user agent. */
export function deviceName(
  userAgent: string | null,
  t: SecurityTexts,
): { name: string; phone: boolean } {
  const ua = userAgent ?? "";
  const phone = /iPhone|iPad|Android|Mobile/i.test(ua);
  // Seeded events hold the finished name already.
  if (ua && !ua.includes("/")) return { name: ua, phone };
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : t("unknownBrowser");
  const system = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  return {
    name: system ? t("deviceOn", { browser, system }) : browser,
    phone,
  };
}
