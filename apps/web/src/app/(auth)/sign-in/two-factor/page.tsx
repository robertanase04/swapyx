import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { safeNext } from "@/lib/safe-next";
import { getMember } from "@/modules/auth/server";
import { listings } from "@/modules/listings";
import { SecondStep } from "./second-step";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("twoFactor");
  return { title: `${t("title")} · Swapyx`, robots: { index: false } };
}

export default async function TwoFactorPage({
  searchParams,
}: PageProps<"/sign-in/two-factor">) {
  const next = safeNext((await searchParams).next, "") || null;
  if (await getMember()) redirect(next ?? "/home");
  return (
    <AuthShell scene={listings[0]!.cover}>
      <SecondStep next={next} />
    </AuthShell>
  );
}
