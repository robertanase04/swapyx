import { resetLinkWorks } from "@swapyx/auth";
import { getDb } from "@swapyx/db";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { listings } from "@/modules/listings";
import { ResetPassword } from "./reset-password";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("resetPassword");
  return {
    title: `${t("chooseTitle")} · Swapyx`,
    robots: { index: false },
    // The address holds the secret from the e-mail.
    referrer: "no-referrer",
  };
}

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  const works =
    typeof token === "string" && (await resetLinkWorks(getDb(), token));
  return (
    <AuthShell scene={listings[0]!.cover}>
      <ResetPassword token={works ? token : null} />
    </AuthShell>
  );
}
