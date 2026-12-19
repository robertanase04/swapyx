import {
  BadgeCheck,
  Check,
  Lock,
  ScanFace,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import { cn } from "cn";
import {
  AccountHeading,
  Panel,
  Pill,
  actionClass,
} from "@/components/account/ui";
import { verificationSteps, type VerificationStatus } from "@/modules/account";

export const metadata: Metadata = { title: "Verification · Swapyx" };

const status: Record<
  VerificationStatus,
  { pill: React.ReactNode; dot: string }
> = {
  verified: {
    pill: (
      <Pill tone="good">
        <Check className="size-3" aria-hidden /> Verified
      </Pill>
    ),
    dot: "bg-success text-white",
  },
  todo: {
    pill: <Pill tone="accent">Next step</Pill>,
    dot: "bg-accent text-ink",
  },
  locked: {
    pill: (
      <Pill tone="neutral">
        <Lock className="size-3" aria-hidden /> After ID
      </Pill>
    ),
    dot: "bg-secondary text-muted-foreground",
  },
  optional: {
    pill: <Pill tone="neutral">Optional</Pill>,
    dot: "bg-secondary text-muted-foreground",
  },
};

const levels = [
  { name: "Basic", body: "Email and phone confirmed" },
  { name: "Verified", body: "ID checked. Blue badge on your profile" },
  { name: "Trusted", body: "Address confirmed and 3 good reviews" },
];

export default function VerificationPage() {
  const current = 0;
  return (
    <>
      <AccountHeading
        title="Verification"
        description="Verified members get more answers, show higher in search and can ask for verified-only swaps."
      />

      <Panel>
        <ol className="grid gap-3 sm:grid-cols-3">
          {levels.map((level, index) => (
            <li
              key={level.name}
              className={cn(
                "rounded-xl border p-4",
                index === current && "border-primary bg-primary-soft",
                index === current + 1 && "border-dashed",
              )}
            >
              <p className="flex items-center gap-1.5 font-display font-semibold">
                {index === 1 && (
                  <BadgeCheck className="size-4 text-primary" aria-hidden />
                )}
                {index === 2 && (
                  <Sparkles className="size-4 text-accent" aria-hidden />
                )}
                {level.name}
                {index === current && (
                  <span className="ml-auto text-xs font-semibold text-primary">
                    You are here
                  </span>
                )}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{level.body}</p>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel className="mt-6" title="Steps">
        <ol className="space-y-1">
          {verificationSteps.map((step, index) => (
            <li
              key={step.id}
              className="flex gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                  status[step.status].dot,
                )}
              >
                {step.status === "verified" ? (
                  <Check className="size-4" aria-hidden />
                ) : (
                  index + 1
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{step.label}</p>
                  {status[step.status].pill}
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {step.detail}
                </p>
                {step.status === "todo" && (
                  <button
                    type="button"
                    className={actionClass("primary", "mt-3")}
                  >
                    <ScanFace className="size-4" aria-hidden /> Start ID check
                  </button>
                )}
                {step.status === "optional" && (
                  <button
                    type="button"
                    className={actionClass("outline", "mt-3")}
                  >
                    Connect LinkedIn
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Panel>

      <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck
          className="mt-0.5 size-4 shrink-0 text-success"
          aria-hidden
        />
        Checks are run by a certified identity provider. Swapyx keeps only the
        result, never a copy of your documents.
      </p>
    </>
  );
}
