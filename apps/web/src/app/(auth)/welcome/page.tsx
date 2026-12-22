import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { TermsConsent } from "@/components/legal/terms-consent";
import { AuthHeading, AuthShell } from "@/components/auth/auth-shell";
import { withNext } from "@/components/auth/confirmation";
import { safeNext } from "@/lib/safe-next";
import { getProfile } from "@/modules/account/server";
import { getMember } from "@/modules/auth/server";
import { currentTermsVersion } from "@/modules/legal";
import { listings } from "@/modules/listings";
import { findPopularCities } from "@/modules/search/server";
import { AboutStep } from "./about-step";
import { HomeStep } from "./home-step";
import { PlacesStep } from "./places-step";
import { StepProgress } from "./step-progress";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("welcome");
  return { title: `${t("metaTitle")} · Swapyx`, robots: { index: false } };
}

const steps = ["terms", "about", "places", "home"] as const;
type Step = (typeof steps)[number];

/** One cover per step, so moving on is felt on the right too. */
const scenes: Record<Step, number> = { terms: 4, about: 1, places: 3, home: 0 };

/**
 * The first minutes of a new member. The confirmation link lands here.
 * Only the terms are required; each other step can be skipped, saves by
 * itself and can be edited later under Account.
 */
export default async function WelcomePage({
  searchParams,
}: PageProps<"/welcome">) {
  const query = await searchParams;
  const next = safeNext(query.next, "") || null;
  const member = await getMember();
  if (!member) {
    // A link that expired or was replaced comes back with ?error=.
    if (query.error) {
      redirect(
        `/verify-email?${new URLSearchParams({ problem: "link", ...(next && { next }) })}`,
      );
    }
    redirect(withNext("/sign-in", withNext("/welcome", next)));
  }

  const t = await getTranslations("welcome");
  const asked = steps.find((step) => step === query.step) ?? "about";
  const step: Step = !member.acceptedTerms
    ? "terms"
    : asked === "terms"
      ? "about"
      : asked;
  const stepUrl = (to: Step) =>
    `/welcome?${new URLSearchParams({ step: to, ...(next && { next }) })}`;

  return (
    <AuthShell wide scene={listings[scenes[step]]!.cover}>
      <StepProgress current={steps.indexOf(step) + 1} total={steps.length} />
      {step === "terms" && (
        <>
          <AuthHeading title={t("termsTitle", { name: member.name })}>
            {t("termsBody")}{" "}
            {(await getLocale()) !== "en" && t("termsLanguage")}
          </AuthHeading>
          <div lang="en" className="mt-8">
            <TermsConsent
              version={currentTermsVersion}
              next={stepUrl("about")}
            />
          </div>
        </>
      )}
      {step === "about" && <About userId={member.id} to={stepUrl("places")} />}
      {step === "places" && (
        <Places
          userId={member.id}
          back={stepUrl("about")}
          to={stepUrl("home")}
        />
      )}
      {step === "home" && (
        <HomeStep back={stepUrl("places")} next={next} name={member.name} />
      )}
    </AuthShell>
  );
}

async function About({ userId, to }: { userId: string; to: string }) {
  const { profile } = await getProfile(userId);
  const t = await getTranslations("welcome");
  return (
    <>
      <AuthHeading title={t("aboutTitle")}>{t("aboutBody")}</AuthHeading>
      <AboutStep
        to={to}
        profile={{
          displayName: profile?.displayName ?? "",
          work: profile?.work ?? "",
          bio: profile?.bio ?? "",
          languages: profile?.languages ?? [],
        }}
      />
    </>
  );
}

async function Places({
  userId,
  back,
  to,
}: {
  userId: string;
  back: string;
  to: string;
}) {
  const [{ profile }, popular, t] = await Promise.all([
    getProfile(userId),
    findPopularCities(),
    getTranslations("welcome"),
  ]);
  return (
    <>
      <AuthHeading title={t("placesTitle")}>{t("placesBody")}</AuthHeading>
      <PlacesStep
        back={back}
        to={to}
        chosen={profile?.wantsToVisit ?? []}
        popular={popular}
      />
    </>
  );
}
