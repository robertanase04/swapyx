import type { Metadata } from "next";
import { AccountHeading } from "@/components/account/ui";
import { history } from "@/modules/account";
import { getListing } from "@/modules/listings";
import { HistoryList } from "./history-list";

export const metadata: Metadata = { title: "History · Swapyx" };

export default function HistoryPage() {
  const items = history.map((item) => ({
    ...item,
    cover: getListing(item.coverId)!.cover,
  }));
  const nightsHosted = history
    .filter((h) => h.role === "host")
    .reduce((s, h) => s + h.nights, 0);
  const nightsAway = history
    .filter((h) => h.role === "guest")
    .reduce((s, h) => s + h.nights, 0);

  return (
    <>
      <AccountHeading
        title="History"
        description="Every swap and stay, as a guest and as a host."
      />
      <dl className="mb-6 grid grid-cols-3 gap-3">
        {[
          { label: "Swaps", value: history.length },
          { label: "Nights hosted", value: nightsHosted },
          { label: "Nights away", value: nightsAway },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-card p-4 shadow-card">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
      <HistoryList items={items} />
    </>
  );
}
