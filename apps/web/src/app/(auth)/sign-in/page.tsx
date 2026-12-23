import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AuthHeading,
  AuthShell,
  authLinkClass,
} from "@/components/auth/auth-shell";
import { withNext } from "@/components/auth/confirmation";
import { safeNext } from "@/lib/safe-next";
import { getMember } from "@/modules/auth/server";
import { listings } from "@/modules/listings";
import { SignInForm } from "./sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signIn");
  return { title: `${t("metaTitle")} · Swapyx`, robots: { index: false } };
}

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const query = await searchParams;
  const next = safeNext(query.next, "") || null;
  if (await getMember()) redirect(next ?? "/explore");

  const t = await getTranslations("signIn");

  return (
    <AuthShell scene={listings[0]!.cover}>
      <AuthHeading title={t("title")}>{t("intro")}</AuthHeading>
      {query.password === "changed" && (
        <p
          role="status"
          className="mt-6 rounded-xl bg-success-soft px-4 py-3 text-sm text-success"
        >
          {t("passwordChanged")}
        </p>
      )}
      <SignInForm next={next} />
      <p className="mt-8 text-sm text-muted-foreground">
        {t("notMember")}{" "}
        <Link href={withNext("/sign-up", next)} className={authLinkClass}>
          {t("createAccount")}
        </Link>
      </p>
    </AuthShell>
  );
}
