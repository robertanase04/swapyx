import { MailCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { actionClass } from "@/components/account/ui";
import { AuthHeading, AuthShell } from "@/components/auth/auth-shell";
import { confirmAgain, firstSignIn } from "@/components/auth/confirmation";
import { safeNext } from "@/lib/safe-next";
import { listings } from "@/modules/listings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("emailConfirmed");
  return { title: `${t("metaTitle")} · Swapyx`, robots: { index: false } };
}

/** Where the link in the confirmation e-mail lands. It signs nobody in. */
export default async function EmailConfirmedPage({
  searchParams,
}: PageProps<"/email-confirmed">) {
  const query = await searchParams;
  const next = safeNext(query.next, "") || null;
  // A link that expired or was replaced comes back with ?error=.
  if (query.error) {
    redirect(confirmAgain("link", next));
  }
  const t = await getTranslations("emailConfirmed");
  return (
    <AuthShell scene={listings[4]!.cover}>
      <span className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-success-soft text-success">
        <MailCheck className="size-7" aria-hidden />
      </span>
      <AuthHeading title={t("title")}>{t("body")}</AuthHeading>
      <Link
        href={firstSignIn(next)}
        className={actionClass("primary", "mt-8 h-12 w-full text-base")}
      >
        {t("signIn")}
      </Link>
    </AuthShell>
  );
}
