const facts = [
  { term: "Wi-Fi, measured there", detail: "240 Mbps down, 95 up" },
  { term: "Desk", detail: "140 cm, by the window" },
  { term: "Chair", detail: "Adjustable, with armrests" },
  { term: "Time zone", detail: "2 hours behind Cluj-Napoca" },
  { term: "Nearest coworking", detail: "6 minutes on foot" },
];

/** What a listing will say about working there, with made-up values. */
export function DeskFacts() {
  return (
    <figure>
      <dl className="divide-y rounded-2xl bg-card px-5 sm:px-7">
        {facts.map(({ term, detail }) => (
          <div
            key={term}
            className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-4"
          >
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-display text-lg font-semibold">{detail}</dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-4 text-sm text-muted-foreground">
        An example listing in Lisbon.
      </figcaption>
    </figure>
  );
}
