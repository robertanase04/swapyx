import { BadgeCheck, Check, Lock, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { cn } from "cn";
import {
  IdentityCheck,
  type IdentityStage,
} from "@/components/account/identity-check";
import { AccountHeading, Panel, Pill } from "@/components/account/ui";
import { getVerification, type CheckStatus } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { formatDate } from "@/lib/format";
import { getIdentityCheck, identityIsOn } from "@/modules/identity/server";

export const metadata: Metadata = { title: "Verification · Swapyx" };

type StepStatus =
  "verified" | "pending" | "rejected" | "todo" | "locked" | "optional";

const status: Record<StepStatus, { pill: React.ReactNode; dot: string }> = {
  verified: {
    pill: (
      <Pill tone="good">
        <Check className="size-3" aria-hidden /> Verified
      </Pill>
    ),
    dot: "bg-success text-white",
  },
  pending: {
    pill: <Pill tone="warn">Being checked</Pill>,
    dot: "bg-warning-soft text-warning",
  },
  rejected: {
    pill: <Pill tone="warn">Didn&apos;t work</Pill>,
    dot: "bg-warning-soft text-warning",
  },
  todo: {
    pill: <Pill tone="accent">To do</Pill>,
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
  { name: "Trusted", body: "Address confirmed too" },
];

const stepStatus = (check: CheckStatus, otherwise: StepStatus): StepStatus =>
  check === "none" ? otherwise : check;

export default async function VerificationPage() {
  const member = await requireMember("/account/verification");
  // First, so that a result that just arrived shows below.
  const check = await getIdentityCheck(member.id);
  const canStart = identityIsOn();
  const { email, phone, identity, address, linkedin } = await getVerification(
    member.id,
  );
  const hasPhotos =
    check?.providerDataDueAt && !check.providerDataRequestedAt
      ? check.providerDataDueAt
      : null;
  const photosUntil = hasPhotos && formatDate(hasPhotos);
  const stage: IdentityStage =
    check?.status === "verified"
      ? "verified"
      : check?.status === "rejected"
        ? "failed"
        : check?.status !== "pending"
          ? "none"
          : check.method === "video_call"
            ? "call"
            : check.submittedAt
              ? "checking"
              : "unfinished";
  const idChecked = identity.status === "verified";
  const current = idChecked
    ? address.status === "verified"
      ? 2
      : 1
    : email.verified && phone.verified
      ? 0
      : -1;

  const steps: {
    id: string;
    label: string;
    detail: string;
    status: StepStatus;
  }[] = [
    {
      id: "email",
      label: "Email address",
      detail: email.value,
      status: email.verified ? "verified" : "todo",
    },
    {
      id: "phone",
      label: "Phone number",
      detail: phone.value ?? "Not added yet. You can add it in your profile.",
      status: phone.verified ? "verified" : "todo",
    },
    {
      id: "identity",
      label: "Government ID",
      detail:
        identity.status === "rejected" && identity.failureReason
          ? identity.failureReason
          : "Passport, ID card or driving licence.",
      status:
        identity.status === "pending" && !check?.submittedAt
          ? "todo"
          : stepStatus(identity.status, "todo"),
    },
    {
      id: "address",
      label: "Proof of address",
      detail: "A bill or bank statement from the last 6 months, in your name.",
      status: stepStatus(address.status, idChecked ? "todo" : "locked"),
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      detail: "Shows your work on your profile.",
      status: stepStatus(linkedin.status, "optional"),
    },
  ];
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

      <Panel
        className="mt-6"
        title="Steps"
        description={
          canStart
            ? "Phone, address and LinkedIn checks can't be started here yet."
            : "Phone, ID, address and LinkedIn checks can't be started here yet."
        }
      >
        <ol className="space-y-1">
          {steps.map((step, index) => (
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
                {step.id === "identity" && (
                  <IdentityCheck
                    canStart={canStart}
                    stage={stage}
                    photosUntil={photosUntil}
                  />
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
        Swapyx keeps only the result, never a copy of your ID or your selfie.
        The badge says who a member is. It says nothing about their home.
      </p>
    </>
  );
}
