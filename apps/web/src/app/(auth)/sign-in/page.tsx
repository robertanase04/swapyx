import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HomeCover } from "@/components/brand/home-cover";
import { Wordmark } from "@/components/landing/wordmark";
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
  const next = safeNext((await searchParams).next);
  if (await getMember()) redirect(next);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-5 py-5 sm:px-8 lg:px-14">
        <Link href="/explore" aria-label="Swapyx, explore homes">
          <Wordmark />
        </Link>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-4xl font-bold tracking-[-0.03em]">
            Welcome back
          </h1>
          <p className="mt-2 text-muted-foreground">
            Sign in to see your swaps and points.
          </p>
          <SignInForm next={next} />
          <p className="mt-8 text-sm text-muted-foreground">
            Not a member yet?{" "}
            <Link
              href="/#waitlist"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Join the waitlist
            </Link>
          </p>
        </main>
      </div>
      <div className="hidden p-3 pl-0 lg:block" aria-hidden>
        <HomeCover
          scene={listings[0]!.cover}
          className="h-full w-full rounded-2xl"
        />
      </div>
    </div>
  );
}
