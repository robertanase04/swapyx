import { MailCheck, MailWarning } from "lucide-react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Pill, actionClass } from "@/components/account/ui";
import {
  AuthHeading,
  AuthShell,
  authLinkClass,
} from "@/components/auth/auth-shell";
import {
  firstSignIn,
  firstSteps,
  withNext,
} from "@/components/auth/confirmation";
import { emailIsSimulated } from "@/lib/email-mode";
import { safeNext } from "@/lib/safe-next";
import { getMember } from "@/modules/auth/server";
import {
  accountMailSubject,
  readTestInbox,
  type TestMail,
} from "@/modules/notifications/server";
import { listings } from "@/modules/listings";
import { ConfirmationAddress, SendAgain } from "./send-again";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("verifyEmail");
  return { title: `${t("metaTitle")} · Swapyx`, robots: { index: false } };
}

/** Stands in for the inbox while e-mails aren't sent (test version only). */
function TestInbox({ mail, subject }: { mail: TestMail; subject: string }) {
  const t = useTranslations("verifyEmail");
  return (
    <section
      aria-labelledby="test-inbox"
      className="mt-8 rounded-2xl border border-dashed border-input bg-card p-5"
    >
      <Pill tone="accent">{t("testVersion")}</Pill>
      <h2 id="test-inbox" className="mt-3 font-semibold">
        {t("testTitle")}
      </h2>
      <div className="mt-3 rounded-xl bg-secondary/60 p-4">
        <p className="truncate text-sm text-muted-foreground">
          {t("testTo", { address: mail.to })}
        </p>
        <p className="mt-0.5 font-semibold">{subject}</p>
        {/* A plain link: it leaves for the sign-in service, as from an inbox. */}
        <a
          href={mail.link}
          className={actionClass("primary", "mt-4 h-11 w-full text-base")}
        >
          {mail.kind === "confirm_email" ? t("testConfirm") : t("testSignIn")}
        </a>
      </div>
    </section>
  );
}

export default async function VerifyEmailPage({
  searchParams,
}: PageProps<"/verify-email">) {
  const query = await searchParams;
  const next = safeNext(query.next, "") || null;
  // Also how this tab moves on after signing in from another one.
  if (await getMember()) redirect(firstSteps(next));
  const failed = query.problem === "link";
  const mail = await readTestInbox();
  const t = await getTranslations("verifyEmail");
  const Icon = failed ? MailWarning : MailCheck;

  return (
    <AuthShell scene={listings[4]!.cover}>
      <span
        className={`mb-6 flex size-14 items-center justify-center rounded-2xl ${failed ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary"}`}
      >
        <Icon className="size-7" aria-hidden />
      </span>
      {failed ? (
        <AuthHeading title={t("failedTitle")}>{t("failedBody")}</AuthHeading>
      ) : (
        <AuthHeading title={t("title")}>
          {t.rich("intro", { address: () => <ConfirmationAddress /> })}
        </AuthHeading>
      )}
      {mail && !failed && (
        <TestInbox mail={mail} subject={await accountMailSubject(mail)} />
      )}
      {query.problem === "unconfirmed" && (
        <p
          role="status"
          className="mt-6 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          {t("notYet")}
        </p>
      )}
      {!failed && (
        <Link
          href={firstSignIn(next)}
          className={actionClass("primary", "mt-8 h-12 w-full text-base")}
        >
          {t("confirmed")}
        </Link>
      )}
      {(failed || mail?.kind !== "account_exists") && (
        <SendAgain next={next} failed={failed} simulated={emailIsSimulated()} />
      )}
      <p className="mt-8 text-sm text-muted-foreground">
        {t("wrongAddress")}{" "}
        <Link href={withNext("/sign-up", next)} className={authLinkClass}>
          {t("startAgain")}
        </Link>
      </p>
    </AuthShell>
  );
}
