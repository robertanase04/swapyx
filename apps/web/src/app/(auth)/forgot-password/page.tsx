import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { turnstileKeys } from "@/lib/turnstile";
import { listings } from "@/modules/listings";
import { ForgotPassword } from "./forgot-password";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("resetPassword");
  return { title: `${t("metaTitle")} · Swapyx`, robots: { index: false } };
}

// Open to signed-in members too: they may have forgotten theirs.
export default function ForgotPasswordPage() {
  return (
    <AuthShell scene={listings[0]!.cover}>
      <ForgotPassword turnstileSiteKey={turnstileKeys()?.siteKey ?? null} />
    </AuthShell>
  );
}
