/** The help and legal pages: `pages/<language>/<page>.md`. */
export const pageNames = [
  "help",
  "terms",
  "privacy",
  "cookies",
  "community",
  "cancellations",
  "points",
  "notice",
] as const;
export type PageName = (typeof pageNames)[number];

/** Markdown, or a `:::kind … :::` box around some. */
export type PageBlock = { kind: string | null; markdown: string };

export type PagePart = { id: string; title: string; markdown: string };

const HEADING = /^## (.+) \{#([a-z-]+)\}$/;

/** What stands above the first `## Title {#id}`, then each section. */
export function parsePage(source: string): {
  intro: string;
  sections: PagePart[];
} {
  const intro: string[] = [];
  const sections: (Omit<PagePart, "markdown"> & { lines: string[] })[] = [];
  for (const line of source.split("\n")) {
    const heading = HEADING.exec(line);
    if (heading) {
      sections.push({ title: heading[1]!, id: heading[2]!, lines: [] });
    } else if (line.startsWith("## ")) {
      throw new Error(`This heading has no {#id}: ${line}`);
    } else {
      (sections.at(-1)?.lines ?? intro).push(line);
    }
  }
  return {
    intro: intro.join("\n").trim(),
    sections: sections.map(({ lines, ...section }) => ({
      ...section,
      markdown: lines.join("\n").trim(),
    })),
  };
}

/** A help topic's `### Question` parts. */
export function parseQuestions(markdown: string) {
  return markdown
    .split(/^### /m)
    .slice(1)
    .map((part) => {
      const end = part.indexOf("\n");
      return {
        question: part.slice(0, end).trim(),
        answer: part.slice(end).trim(),
      };
    });
}

/** Separates the `:::kind … :::` boxes from the text around them. */
export function splitBlocks(markdown: string): PageBlock[] {
  return markdown
    .split(/^:::([a-z]+)\n([\s\S]*?)\n:::$/m)
    .flatMap((_, at, parts): PageBlock[] => {
      if (at % 3 === 1) return [{ kind: parts[at]!, markdown: parts[at + 1]! }];
      if (at % 3 === 2 || !parts[at]!.trim()) return [];
      return [{ kind: null, markdown: parts[at]!.trim() }];
    });
}

/** Puts the values in place of `{name}`. A name without one is a mistake. */
export function fillPage(
  source: string,
  values: Record<string, string | number>,
): string {
  return source.replace(/\{([a-zA-Z]+)\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`No value for {${name}}`);
    return String(value);
  });
}
