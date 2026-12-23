"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

export type AdminTab = { href: string; label: string; waiting?: number };

export function AdminNav({ tabs }: { tabs: AdminTab[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="border-b bg-card">
      <ul className="relative mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-3 sm:px-6">
        {tabs.map((tab) => {
          const here =
            pathname === tab.href ||
            (tab.href !== "/admin" && pathname.startsWith(`${tab.href}/`));
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "flex items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-semibold whitespace-nowrap transition",
                  here
                    ? "border-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                {Boolean(tab.waiting) && (
                  <span className="rounded-full bg-accent px-1.5 text-xs text-ink tabular-nums">
                    {tab.waiting}
                    <span className="sr-only"> waiting</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
