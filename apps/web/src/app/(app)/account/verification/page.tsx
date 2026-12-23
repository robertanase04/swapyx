import {
  BadgeCheck,
  Check,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { getKnown } from "@/lib/known-server";
import { cn } from "cn";
import {
  IdentityCheck,
  type IdentityStage,
} from "@/components/account/identity-check";
import {
  AccountHeading,
  actionClass,
  Panel,
  Pill,
} from "@/components/account/ui";
import { getVerification, type CheckStatus } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { verifyPath } from "@/modules/hosting";
import { datesIn } from "@/lib/dates";
import { getIdentityCheck, identityIsOn } from "@/modules/identity/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("verification")} · Swapyx` };
}

type StepStatus = "verified" | "pending" | "rejected" | "todo" | "optional";

const status: Record<
  StepStatus,
  {
    tone: "good" | "warn" | "accent" | "neutral";
    icon?: LucideIcon;
    dot: string;
  }
> = {
  verified: {
    tone: "good",
    icon: Check,
    dot: "bg-success text-white",
  },
  pending: {
    tone: "warn",
    dot: "bg-warning-soft text-warning",
  },
  rejected: {
    tone: "warn",
    dot: "bg-warning-soft text-warning",
  },
  todo: {
    tone: "accent",
    dot: "bg-accent text-ink",
  },
  optional: {
    tone: "neutral",
    dot: "bg-secondary text-muted-foreground",
  },
};

const levels = ["basic", "verified", "trusted"] as const;

const stepStatus = (check: CheckStatus, otherwise: StepStatus): StepStatus =>
  check === "none" ? otherwise : check;

export default async function VerificationPage() {
  const member = await requireMember("/account/verification");
  const t = await getTranslations("verification");
  const tHome = await getTranslations("homeCheck");
  const editor = await getTranslations("editor");
  const known = await getKnown();
  const sections = await getTranslations("account");
  // First, so that a result that just arrived shows below.
  const check = await getIdentityCheck(member.id);
  const canStart = identityIsOn();
  const { email, phone, identity, home, linkedin } = await getVerification(
    member.id,
  );
  const hasPhotos =
    check?.providerDataDueAt && !check.providerDataRequestedAt
      ? check.providerDataDueAt
      : null;
  const photosUntil = hasPhotos && datesIn(await getLocale()).date(hasPhotos);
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
    ? home.status === "verified"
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
      label: t("email"),
      detail: email.value,
      status: email.verified ? "verified" : "todo",
    },
    {
      id: "phone",
      label: t("phone"),
      detail: phone.value ?? t("phoneMissing"),
      status: phone.verified ? "verified" : "todo",
    },
    {
      id: "identity",
      label: t("identity"),
      detail:
        identity.status === "rejected" && identity.failureReason
          ? known(identity.failureReason)
          : t("identityBody"),
      status:
        identity.status === "pending" && !check?.submittedAt
          ? "todo"
          : stepStatus(identity.status, "todo"),
    },
    {
      id: "home",
      label: t("address"),
      detail: t("addressBody"),
      status: stepStatus(home.status, "todo"),
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      detail: t("linkedinBody"),
      status: stepStatus(linkedin.status, "optional"),
    },
  ];
  return (
    <>
      <AccountHeading
        title={sections("verification")}
        description={t("intro")}
      />

      <Panel>
        <ol className="grid gap-3 sm:grid-cols-3">
          {levels.map((level, index) => (
            <li
              key={level}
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
                {t(level)}
                {index === current && (
                  <span className="ml-auto text-xs font-semibold text-primary">
                    {t("here")}
                  </span>
                )}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(`${level}Body`)}
              </p>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel
        className="mt-6"
        title={t("steps")}
        description={t(canStart ? "notYet" : "notYetId")}
      >
        <ol className="space-y-1">
          {steps.map((step, index) => {
            const { tone, icon: Icon, dot } = status[step.status];
            return (
              <li
                key={step.id}
                className="flex gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                    dot,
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
                    <Pill tone={tone}>
                      {Icon && <Icon className="size-3" aria-hidden />}{" "}
                      {t(step.status)}
                    </Pill>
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
                  {step.id === "home" && home.status !== "verified" && (
                    <Link
                      href={
                        home.listingId
                          ? verifyPath(home.listingId)
                          : "/homes/new"
                      }
                      className={actionClass("outline", "mt-3")}
                    >
                      {home.listingId ? tHome("title") : editor("newTitle")}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Panel>

      <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck
          className="mt-0.5 size-4 shrink-0 text-success"
          aria-hidden
        />
        {t("keepsOnly")}
      </p>
    </>
  );
}
