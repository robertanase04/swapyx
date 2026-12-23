import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import english from "../messages/en.json";
import { knownKey, knownText } from "../src";

const root = fileURLToPath(new URL("../../..", import.meta.url));

/** Where texts for members are written in English. */
const sources = [
  "packages/{core,billing,identity}/src/**/*.ts",
  "packages/validation/src/{hosting,legal,waitlist}.ts",
  "apps/web/src/modules/{account,auth,billing,hosting,identity,messages,swaps,withdrawals}/**/*.ts",
  "apps/web/src/lib/api-response.ts",
  "apps/web/src/app/api/v1/{conversations,me,places,reports,swaps,waitlist}/**/*.ts",
];

/** Never reach a member: mistakes in code, and tools for our team. */
const notForMembers = new Set([
  "A grant must be positive.",
  "Amount must be a non-zero integer.",
  "The request body must be JSON.",
  "before and after are numbers.",
  "upTo must be a number.",
  "clientId must be 8 to 64 characters.",
  "Explain the decision.",
  "Say what you did about it.",
  "This withdrawal is already handled.",
  "Say why, in words for the member.",
  "This call isn't waiting.",
  "Check not found.",
  "Tell the owner why, in 10 to 1,000 characters.",
  "This check isn't waiting.",
  "This home is hidden after a report. Settle that first.",
  "This home isn't verified.",
  "The owner's account isn't active.",
  "This report is already decided.",
  "The Terms need the separate acceptance of the listed clauses.",
  // In e-mails only: packages/i18n/emails has them.
  "They are closing their Swapyx account.",
  "Their Swapyx account is no longer active.",
  "They withdrew from buying the points for this stay.",
  "Only the Swapyx team can do this.",
  "Outdated version.",
  "This page link is out of date.",
  "The map needs an area (bbox).",
]);

/** Built from parts, so the scan can't read them; tested below. */
const builtFromParts =
  /^7 (must be|is not a real|suggested|Your home|needs at least|can't be|can be at most)/;

/** Sentences and points history lines, with 7 for every `${…}`. */
function textsIn(path: string): string[] {
  const file = ts.createSourceFile(
    path,
    readFileSync(`${root}/${path}`, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    // Errors for us, and SQL.
    if (
      (ts.isNewExpression(node) && node.expression.getText() === "Error") ||
      (ts.isCallExpression(node) &&
        node.expression.getText().startsWith("console.")) ||
      ts.isTaggedTemplateExpression(node)
    ) {
      return;
    }
    let text: string | null = null;
    if (ts.isStringLiteralLike(node)) text = node.text;
    if (ts.isTemplateExpression(node)) {
      text = [
        node.head.text,
        ...node.templateSpans.map((span) => `7${span.literal.text}`),
      ].join("");
    }
    if (text?.includes(" ")) {
      const isHistoryLine =
        ts.isPropertyAssignment(node.parent) &&
        node.parent.name.getText() === "description";
      if (/^\S.*\.$/s.test(text) || isHistoryLine) found.push(text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const say = (text: string) =>
  knownText(text, {
    has: (key) => key in english.known,
    translate: (key, values) => `${key} ${JSON.stringify(values)}`,
    stay: (checkIn, checkOut) => `${checkIn}/${checkOut}`,
  });

describe("known texts", () => {
  it("are stored under the key of their English text", () => {
    for (const [key, text] of Object.entries(english.known)) {
      // {n, plural, one {# point} other {# points}} → {n} points
      const plain = text
        .replace(/\{(\w+), plural, .*?other \{# ?(.*?)\}\}/g, "{$1} $2")
        .replace(/\{(\w+), number\}/g, "{$1}");
      expect(key).toBe(knownKey(plain));
    }
  });

  it("have a translation for everything written for members", () => {
    const missing = sources
      .flatMap((pattern) => globSync(pattern, { cwd: root }))
      // What our team does in /admin is in English.
      .filter((path) => !/core\/src\/(moderation|admin)\.ts$/.test(path))
      .flatMap((path) => textsIn(path).map((text) => ({ path, text })))
      .filter(({ text }) => !notForMembers.has(text))
      .filter(({ text }) => !builtFromParts.test(text))
      .filter(({ text }) => say(text) === text)
      .map(({ path, text }) => `${path}: ${text}`);
    expect(missing).toEqual([]);
  });

  it("keep names, numbers and dates", () => {
    expect(say("This stay costs 1,200 points and you have 90.")).toBe(
      'this_stay_costs_n_points_and_you_have_n {"n":1200,"m":90}',
    );
    expect(say("The home in New York takes stays of 7 to 60 nights.")).toBe(
      'the_home_in_name_takes_stays_of_n_to_n_nights {"name":"New York","n":7,"m":60}',
    );
    expect(
      say(
        "Ana B. suggested other dates: 5 Sept 2027 – 5 Mar 2028, and a straight swap, without points.",
      ),
    ).toBe(
      'name_suggested_other_dates_dates_and_a_straight_swap_without_points {"name":"Ana B.","dates":"2027-09-05/2028-03-05"}',
    );
    expect(say("Your review needs at least 30 characters.")).toBe(
      'your_review_needs_at_least_n_characters {"n":30}',
    );
    expect(say("This swap is already cancelled.")).toBe(
      "this_swap_is_already_closed {}",
    );
    expect(say("Ana suggested settling the difference in points.")).toBe(
      'name_suggested_settling_the_difference_in_points {"name":"Ana"}',
    );
  });

  it("translate both halves of a two-part text", () => {
    expect(
      say(
        "Put your home on the map. Your home is public, so this can't be empty.",
      ),
    ).toBe(
      "put_your_home_on_the_map {} your_home_is_public_so_this_cant_be_empty {}",
    );
  });

  it("leave a text they don't know as it is", () => {
    expect(say("Something new.")).toBe("Something new.");
  });
});
