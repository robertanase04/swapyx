import { MailCheck, MailWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Pill, actionClass } from "@/components/account/ui";
import {
  AuthHeading,
  AuthShell,
  authLinkClass,
} from "@/components/auth/auth-shell";
import { withNext } from "@/components/auth/confirmation";
import { emailIsSimulated } from "@/lib/email-mode";
import { safeNext } from "@/lib/safe-next";
import { getMember } from "@/modules/auth/server";
import { readTestInbox, type TestMail } from "@/modules/notifications/server";
import { listings } from "@/modules/listings";
import { ConfirmationAddress, SendAgain } from "./send-again";

export const metadata: Metadata = {
  title: "Confirm your email · Swapyx",
  robots: { index: false },
};

/** Stands in for the inbox while e-mails aren't sent (test version only). */
function TestInbox({ mail }: { mail: TestMail }) {
  return (
    <section
      aria-labelledby="test-inbox"
      className="mt-8 rounded-2xl border border-dashed border-input bg-card p-5"
    >
      <Pill tone="accent">Test version</Pill>
      <h2 id="test-inbox" className="mt-3 font-semibold">
        Emails aren&apos;t sent here, so here&apos;s yours
      </h2>
      <div className="mt-3 rounded-xl bg-secondary/60 p-4">
        <p className="truncate text-sm text-muted-foreground">To {mail.to}</p>
        <p className="mt-0.5 font-semibold">{mail.subject}</p>
        {/* A plain link: it leaves for the sign-in service, as from an inbox. */}
        <a
          href={mail.link}
          className={actionClass("primary", "mt-4 h-11 w-full text-base")}
        >
          {mail.kind === "confirm_email" ? "Confirm my email" : "Sign in"}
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
  // Also how this tab moves on after the link was opened in another one.
  if (await getMember()) redirect(withNext("/welcome", next));
  const failed = query.problem === "link";
  const mail = await readTestInbox();
  const Icon = failed ? MailWarning : MailCheck;

  return (
    <AuthShell scene={listings[4]!.cover}>
      <span
        className={`mb-6 flex size-14 items-center justify-center rounded-2xl ${failed ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary"}`}
      >
        <Icon className="size-7" aria-hidden />
      </span>
      {failed ? (
        <AuthHeading title="That link no longer works">
          Links last 24 hours, and a newer one replaces the older. Send yourself
          a new one.
        </AuthHeading>
      ) : (
        <AuthHeading title="Check your inbox">
          We wrote to <ConfirmationAddress />. Open the link in that email to
          finish joining.
        </AuthHeading>
      )}
      {mail && !failed && <TestInbox mail={mail} />}
      {(failed || mail?.kind !== "account_exists") && (
        <SendAgain next={next} failed={failed} simulated={emailIsSimulated()} />
      )}
      <p className="mt-8 text-sm text-muted-foreground">
        Wrong address?{" "}
        <Link href={withNext("/sign-up", next)} className={authLinkClass}>
          Start again
        </Link>
      </p>
    </AuthShell>
  );
}
