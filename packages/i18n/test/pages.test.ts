import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  fillPage,
  locales,
  pageNames,
  parsePage,
  parseQuestions,
  splitBlocks,
  type PageName,
} from "../src";

const fileOf = (locale: string, page: PageName) =>
  new URL(`../pages/${locale}/${page}.md`, import.meta.url);
const read = (locale: string, page: PageName) =>
  readFileSync(fileOf(locale, page), "utf8");

const all = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? match[0]);

/**
 * Everything but the words. A section that loses a list item, a link or an
 * article number in translation says something else than the English one.
 */
function shapeOf(source: string) {
  const { intro, sections } = parsePage(source);
  return [{ id: "intro", title: "", markdown: intro }, ...sections].map(
    ({ id, markdown }) => ({
      id,
      // Each line in order: a heading, a list item, a row, a box or a text.
      lines: markdown
        .split("\n")
        .filter(Boolean)
        .map((line) => /^(#+ |- |\d+\. |\| |> |:::[a-z]*)/.exec(line)?.[0]),
      cells: all(markdown, /\|/g).length,
      links: all(markdown, /\]\(([^)]+)\)/g).sort(),
      code: all(markdown, /`([^`]+)`/g).sort(),
      values: all(markdown, /\{(\w+)\}/g).sort(),
      bold: all(markdown, /\*\*/g).length,
      // Numbers of sections, articles, days, points and euros.
      numbers: all(markdown.replace(/^\d+\. /gm, ""), /\d+/g).sort(),
    }),
  );
}

describe.each(locales)("%s", (locale) => {
  it.each(pageNames)("says in %s what the English page says", (page) => {
    expect(existsSync(fileOf(locale, page))).toBe(true);
    expect(shapeOf(read(locale, page))).toEqual(shapeOf(read("en", page)));
  });
});

describe("the parts of a page", () => {
  it("are its introduction and its sections", () => {
    expect(
      parsePage("Hello.\n\n## One {#one}\n\nText.\n\n## Two {#two}\n\nMore."),
    ).toEqual({
      intro: "Hello.",
      sections: [
        { id: "one", title: "One", markdown: "Text." },
        { id: "two", title: "Two", markdown: "More." },
      ],
    });
    expect(() => parsePage("## No id")).toThrow("no {#id}");
  });

  it("are questions with answers in a help topic", () => {
    expect(parseQuestions("### Why?\n\nSo.\n\n### How?\n\nThus.")).toEqual([
      { question: "Why?", answer: "So." },
      { question: "How?", answer: "Thus." },
    ]);
  });

  it("are boxes and the text around them", () => {
    expect(splitBlocks("Before.\n\n:::free\nBox.\n:::\n\nAfter.")).toEqual([
      { kind: null, markdown: "Before." },
      { kind: "free", markdown: "Box." },
      { kind: null, markdown: "After." },
    ]);
  });

  it("need a value for every name", () => {
    expect(fillPage("{a} and {b}", { a: "x", b: 2 })).toBe("x and 2");
    expect(() => fillPage("{c}", {})).toThrow("{c}");
  });
});
