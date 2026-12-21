import type { Metadata } from "next";
import { TermsConsent } from "@/components/legal/terms-consent";
import { currentTermsVersion, formatLegalDate } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Accept the terms · Swapyx",
  robots: { index: false },
};

/**
 * Shown after sign-up (any sign-in method) and whenever the Terms change in
 * a way members must agree to again.
 */
export default async function AcceptPage({
  searchParams,
}: PageProps<"/legal/accept">) {
  const { next } = await searchParams;
  const target =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
      ? next
      : "/explore";

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
        Before you start
      </h1>
      <p className="mt-3 text-muted-foreground">
        Swapyx works because members trust each other. Please read and accept
        our terms, in effect from {formatLegalDate(currentTermsVersion)}.
      </p>
      <div className="mt-8">
        <TermsConsent version={currentTermsVersion} next={target} />
      </div>
    </div>
  );
}
