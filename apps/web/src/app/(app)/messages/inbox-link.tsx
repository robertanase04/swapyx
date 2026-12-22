"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "cn";

export function InboxLink({
  conversationId,
  children,
}: {
  conversationId: string;
  children: React.ReactNode;
}) {
  const active = useSelectedLayoutSegment() === conversationId;
  return (
    <Link
      href={`/messages/${conversationId}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex gap-3 rounded-2xl p-3 transition focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        active ? "bg-card shadow-card" : "hover:bg-secondary/60",
      )}
    >
      {children}
    </Link>
  );
}
