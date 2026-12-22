import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { actionClass } from "@/components/account/ui";
import {
  AuthHeading,
  AuthShell,
  authLinkClass,
} from "@/components/auth/auth-shell";
import { withNext } from "@/components/auth/confirmation";
import { signUpIsOpen } from "@/lib/email-mode";
import { safeNext } from "@/lib/safe-next";
import { turnstileKeys } from "@/lib/turnstile";
import { getMember } from "@/modules/auth/server";
import { listings } from "@/modules/listings";
import { SignUpForm } from "./sign-up-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signUp");
  return { title: `${t("metaTitle")} · Swapyx`, robots: { index: false } };
}

const steps = [
  { title: "nextConfirmTitle", body: "nextConfirmBody" },
  { title: "nextAboutTitle", body: "nextAboutBody" },
  { title: "nextHomeTitle", body: "nextHomeBody" },
] as const;

function WhatHappensNext() {
  const t = useTranslations("signUp");
  return (
    <>
      <h2 className="text-lg font-semibold">{t("nextTitle")}</h2>
      <ol className="mt-4 space-y-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3.5">
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-sm font-bold text-primary"
            >
              {index + 1}
            </span>
            <span>
              <span className="block font-semibold">{t(step.title)}</span>
              <span className="block text-sm text-muted-foreground">
                {t(step.body)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export default async function SignUpPage({
  searchParams,
}: PageProps<"/sign-up">) {
  const next = safeNext((await searchParams).next, "") || null;
  if (await getMember()) redirect(next ?? "/explore");
  const t = await getTranslations("signUp");
  const scene = listings[4]!.cover;

  if (!signUpIsOpen()) {
    return (
      <AuthShell scene={scene}>
        <AuthHeading title={t("closedTitle")}>{t("closedBody")}</AuthHeading>
        <Link
          href="/#waitlist"
          className={actionClass("primary", "mt-8 h-12 text-base")}
        >
          {t("joinWaitlist")}
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell scene={scene} aside={<WhatHappensNext />}>
      <AuthHeading title={t("title")}>{t("intro")}</AuthHeading>
      <SignUpForm
        next={next}
        turnstileSiteKey={turnstileKeys()?.siteKey ?? null}
      />
      <p className="mt-4 text-sm text-muted-foreground">
        {t.rich("privacy", {
          link: (text) => (
            <Link href="/legal/privacy" target="_blank" className="underline">
              {text}
            </Link>
          ),
        })}
      </p>
      <p className="mt-8 text-sm text-muted-foreground">
        {t("alreadyMember")}{" "}
        <Link href={withNext("/sign-in", next)} className={authLinkClass}>
          {t("signIn")}
        </Link>
      </p>
    </AuthShell>
  );
}
