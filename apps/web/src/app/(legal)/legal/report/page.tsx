import type { Metadata } from "next";
import Link from "next/link";
import { ReportForm } from "@/components/legal/report-form";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Report content or a member · Swapyx",
  description: "Tell Swapyx about illegal content or a breach of its rules.",
};

export default function ReportPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Report content or a member
      </h1>
      <p className="mt-3 max-w-[62ch] text-muted-foreground">
        Tell us about a listing, profile, review or message that is illegal or
        breaks our{" "}
        <Link
          href="/legal/community"
          className="font-medium text-primary hover:underline"
        >
          Community Guidelines
        </Link>
        . You don&apos;t need an account. We review every report, tell you what
        we decided, and never tell the member who reported them.
      </p>
      <p className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm">
        <strong>If someone is in danger, call 112 first.</strong> For an urgent
        problem during a stay, also write to{" "}
        <a
          href={`mailto:${operator.safetyEmail}`}
          className="font-medium underline"
        >
          {operator.safetyEmail}
        </a>
        .
      </p>
      <div className="mt-10">
        <ReportForm fallbackEmail={operator.safetyEmail} />
      </div>
    </div>
  );
}
