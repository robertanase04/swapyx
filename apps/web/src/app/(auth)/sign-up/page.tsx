import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: "Create your account · Swapyx",
  robots: { index: false },
};

const steps = [
  {
    title: "Confirm your email",
    body: "One click, so we know we can reach you.",
  },
  {
    title: "Introduce yourself",
    body: "A few lines about you and where you'd like to go.",
  },
  {
    title: "Add your home",
    body: "Swap it directly, or host and earn points.",
  },
];

function WhatHappensNext() {
  return (
    <>
      <h2 className="text-lg font-semibold">What happens next</h2>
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
              <span className="block font-semibold">{step.title}</span>
              <span className="block text-sm text-muted-foreground">
                {step.body}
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
  const scene = listings[4]!.cover;

  if (!signUpIsOpen()) {
    return (
      <AuthShell scene={scene}>
        <AuthHeading title="Opening soon">
          New accounts aren&apos;t open yet. Join the waitlist and we&apos;ll
          write to you when they are.
        </AuthHeading>
        <Link
          href="/#waitlist"
          className={actionClass("primary", "mt-8 h-12 text-base")}
        >
          Join the waitlist
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell scene={scene} aside={<WhatHappensNext />}>
      <AuthHeading title="Create your account">
        Creating an account is free. You can add your home later.
      </AuthHeading>
      <SignUpForm
        next={next}
        turnstileSiteKey={turnstileKeys()?.siteKey ?? null}
      />
      <p className="mt-4 text-sm text-muted-foreground">
        Our{" "}
        <Link href="/legal/privacy" target="_blank" className="underline">
          Privacy Policy
        </Link>{" "}
        explains how we use this information.
      </p>
      <p className="mt-8 text-sm text-muted-foreground">
        Already a member?{" "}
        <Link href={withNext("/sign-in", next)} className={authLinkClass}>
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
