"use client";

import {
  BookOpenText,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Images,
  Laptop,
  LayoutGrid,
  MapPin,
  Repeat,
  Sofa,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import {
  EDITOR_SECTIONS,
  editorPath,
  type EditorSection,
  type HomeProgress,
} from "@/modules/hosting";

export const SECTION_INFO: Record<
  EditorSection,
  { label: string; icon: LucideIcon; title: string; description: string }
> = {
  about: {
    label: "About",
    icon: BookOpenText,
    title: "Tell us about your home",
    description: "What people read first. Write it the way you'd say it.",
  },
  place: {
    label: "Location",
    icon: MapPin,
    title: "Where it is",
    description: "The area is public. The exact address stays private.",
  },
  photos: {
    label: "Photos",
    icon: Images,
    title: "Show it as it is",
    description:
      "Honest photos bring guests who already like your home before they arrive.",
  },
  work: {
    label: "Wi-Fi and desk",
    icon: Laptop,
    title: "Wi-Fi and a place to work",
    description: "The first thing many guests check for a stay of weeks.",
  },
  comforts: {
    label: "Comforts and rules",
    icon: Sofa,
    title: "Comforts and house rules",
    description: "What they'll find there, and what you'd like them to do.",
  },
  terms: {
    label: "Swaps and points",
    icon: Repeat,
    title: "Swaps, points and length of stay",
    description: "What you're open to. You can change it any time.",
  },
  calendar: {
    label: "Calendar",
    icon: CalendarDays,
    title: "When it's free",
    description:
      "Every night is free until you close it. Choose the first and the last night.",
  },
};

/** Moving on with unsaved text asks first; the forms mark themselves. */
function keepUnsaved(event: React.MouseEvent) {
  if (
    document.querySelector("form[data-unsaved]") &&
    !window.confirm("Leave without saving your changes?")
  ) {
    event.preventDefault();
  }
}

function StateMark({ state }: { state: "done" | "todo" | "optional" }) {
  if (state === "done") {
    return (
      <span className="flex size-5 items-center justify-center rounded-full bg-success-soft text-success">
        <Check className="size-3.5" aria-hidden strokeWidth={3} />
        <span className="sr-only">, done</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "size-5 rounded-full border-2",
        state === "todo" ? "border-accent" : "border-dashed border-input/60",
      )}
    >
      <span className="sr-only">
        {state === "todo" ? ", needed" : ", optional"}
      </span>
    </span>
  );
}

/** Beside the form on wide screens. */
export function EditorSidebar({
  listingId,
  progress,
}: {
  listingId: string;
  progress: HomeProgress;
}) {
  const pathname = usePathname();
  const items = [
    { href: editorPath(listingId), label: "Overview", icon: LayoutGrid },
    ...EDITOR_SECTIONS.map((section) => ({
      href: editorPath(listingId, section),
      ...SECTION_INFO[section],
      state: progress[section],
    })),
  ];
  return (
    <nav
      aria-label="Your home"
      className="sticky top-24 hidden self-start md:block"
    >
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={keepUnsaved}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-card text-ink shadow-card"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                )}
              >
                <item.icon
                  className={cn("size-[18px]", active && "text-primary")}
                  aria-hidden
                />
                <span className="flex-1">{item.label}</span>
                {"state" in item && <StateMark state={item.state} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same sections as a list, on the overview of small screens. */
export function EditorList({
  listingId,
  progress,
}: {
  listingId: string;
  progress: HomeProgress;
}) {
  return (
    <nav aria-label="Your home" className="md:hidden">
      <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card">
        {EDITOR_SECTIONS.map((section) => {
          const { icon: Icon, label } = SECTION_INFO[section];
          return (
            <li key={section}>
              <Link
                href={editorPath(listingId, section)}
                className="flex items-center gap-3 px-4 py-3.5 active:bg-secondary"
              >
                <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <span className="flex-1 font-medium">{label}</span>
                <StateMark state={progress[section]} />
                <ChevronRight
                  className="size-4 text-muted-foreground"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Title of a section; a draft also shows how far along it is. */
export function SectionHeading({
  listingId,
  section,
  isDraft,
}: {
  listingId: string;
  section: EditorSection;
  isDraft: boolean;
}) {
  const { title, description } = SECTION_INFO[section];
  const step = EDITOR_SECTIONS.indexOf(section) + 1;
  return (
    <div className="mb-6">
      <Link
        href={editorPath(listingId)}
        onClick={keepUnsaved}
        className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground md:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden /> Overview
      </Link>
      {isDraft && (
        <div className="mb-4 flex items-center gap-3">
          <span aria-hidden className="flex flex-1 gap-1 sm:max-w-64">
            {EDITOR_SECTIONS.map((id, index) => (
              <span
                key={id}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  index < step ? "bg-primary" : "bg-primary/15",
                )}
              />
            ))}
          </span>
          <span className="text-sm font-medium text-muted-foreground tabular-nums">
            Step {step} of {EDITOR_SECTIONS.length}
          </span>
        </div>
      )}
      <h2 className="text-3xl font-bold tracking-[-0.025em]">{title}</h2>
      <p className="mt-2 max-w-[60ch] text-muted-foreground">{description}</p>
    </div>
  );
}
