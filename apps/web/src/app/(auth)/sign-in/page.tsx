import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: "Sign in · Swapyx",
  robots: { index: false },
};

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const next = safeNext((await searchParams).next, "") || null;
  if (await getMember()) redirect(next ?? "/explore");

  return (
    <AuthShell scene={listings[0]!.cover}>
      <AuthHeading title="Welcome back">
        Sign in to see your swaps and points.
      </AuthHeading>
      <SignInForm next={next} />
      <p className="mt-8 text-sm text-muted-foreground">
        Not a member yet?{" "}
        <Link href={withNext("/sign-up", next)} className={authLinkClass}>
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
