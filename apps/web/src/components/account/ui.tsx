import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { cn } from "cn";

/** Page title for an account section, with a way back on phones. */
export function AccountHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations("account");
  return (
    <div className="mb-8">
      <Link
        href="/account"
        className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground md:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden /> {t("navLabel")}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-[60ch] text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
  id,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6",
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="font-display text-xl font-semibold">{title}</h2>
            )}
            {description && (
              <p className="mt-1 text-sm text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {action}
        </div>
      )}
      <div>{children}</div>
    </section>
  );
}

/** A label and value with an action, in a list of settings. */
export function Row({
  label,
  value,
  muted,
  action,
  id,
}: {
  id?: string;
  label: string;
  value?: React.ReactNode;
  muted?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <div
      id={id}
      className="flex scroll-mt-24 items-center justify-between gap-4 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
    >
      <div className="min-w-0">
        <p className="font-medium">{label}</p>
        {value && (
          <div
            className={cn(
              "mt-0.5 text-sm",
              muted ? "text-muted-foreground" : "",
            )}
          >
            {value}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const pillTones = {
  good: "bg-success-soft text-success",
  warn: "bg-warning-soft text-warning",
  neutral: "bg-secondary text-muted-foreground",
  brand: "bg-primary-soft text-primary",
  accent: "bg-accent-soft text-ink",
};

export function Pill({
  tone = "neutral",
  children,
  className,
}: {
  tone?: keyof typeof pillTones;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        pillTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PlanPill({
  plan,
}: {
  plan: { pro: boolean; trial?: boolean; freeUntil: Date | null };
}) {
  const t = useTranslations("controls");
  return (
    <Pill tone={plan.pro || plan.freeUntil ? "brand" : "neutral"}>
      {t(
        plan.pro
          ? plan.trial
            ? "planTrial"
            : "planPro"
          : plan.freeUntil
            ? "planFreeMonths"
            : "planFree",
      )}
    </Pill>
  );
}

/** Marks a part of the page that is designed but doesn't work yet. */
export function ComingSoon() {
  const t = useTranslations("controls");
  return <Pill tone="neutral">{t("comingSoon")}</Pill>;
}

const buttonTones = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border bg-card hover:bg-secondary",
  ghost: "hover:bg-secondary",
  danger: "bg-destructive text-white hover:bg-destructive/90",
  dangerOutline:
    "border border-destructive/40 text-destructive hover:bg-destructive/5",
};

export function actionClass(
  tone: keyof typeof buttonTones = "outline",
  className?: string,
) {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50",
    buttonTones[tone],
    className,
  );
}
