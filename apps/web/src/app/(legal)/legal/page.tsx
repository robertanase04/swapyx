import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  documentOrder,
  formatLegalDate,
  legalDocuments,
} from "@/modules/legal";

export const metadata: Metadata = {
  title: "Legal · Swapyx",
  description: "Swapyx terms, privacy, cookies and policies.",
};

export default function LegalIndexPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Legal
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        The rules of Swapyx, in plain language. Each document starts with a
        short summary.
      </p>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2">
        {[
          ...documentOrder.map((id) => legalDocuments[id]),
          {
            id: "report",
            title: "Report content or a member",
            summary: "Tell us about something illegal or against our rules.",
            href: "/legal/report",
            version: "",
          },
        ].map((doc) => (
          <li key={doc.id}>
            <Link
              href={doc.href}
              className="group flex h-full flex-col rounded-2xl bg-card p-5 shadow-card transition hover:shadow-lift"
            >
              <span className="flex items-center justify-between font-display text-lg font-semibold">
                {doc.title}
                <ArrowRight
                  className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary"
                  aria-hidden
                />
              </span>
              <span className="mt-1 text-sm text-muted-foreground">
                {doc.summary}
              </span>
              {doc.version && (
                <span className="mt-3 text-xs text-muted-foreground">
                  Since {formatLegalDate(doc.version)}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
