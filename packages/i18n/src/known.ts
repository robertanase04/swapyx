/**
 * Texts that the packages write in English: rules a member ran into,
 * automatic messages in conversations, points history. They are stored or
 * thrown before anyone knows who will read them, so they are translated
 * where they are shown, from the "known" part of the messages.
 *
 * The key comes from the English text itself, so a new text needs only its
 * translations. test/known.test.ts fails for a text that has none.
 */

export type KnownLookup = {
  has: (key: string) => boolean;
  translate: (key: string, values: Record<string, string | number>) => string;
  /** A stay's dates in the reader's language, from YYYY-MM-DD dates. */
  stay: (checkIn: string, checkOut: string) => string;
};

const KEY_MAX = 80;

/** "Use at most 50 characters." → "use_at_most_n_characters" */
export function knownKey(english: string): string {
  return english
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\{(\w+)\}/g, (_, name) => (/^[nm]$/.test(name) ? "n" : name))
    .replace(/\d[\d,]*/g, "n")
    .replace(/[^a-z]+/g, "_")
    .replace(/^_/, "")
    .slice(0, KEY_MAX)
    .replace(/_+$/, "");
}

/** Numbers in the order they appear: the first is {n}, the second {m}. */
function numbersIn(english: string): Record<string, number> {
  const found = english.match(/\d[\d,]*/g) ?? [];
  return Object.fromEntries(
    ["n", "m"].flatMap((name, index) =>
      found[index] ? [[name, Number(found[index].replaceAll(",", ""))]] : [],
    ),
  );
}

function isoDate(english: string): string | null {
  const date = new Date(`${english} UTC`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/** The English text in the reader's language, or as it is when unknown. */
export function knownText(english: string, lookup: KnownLookup): string {
  const say = (template: string, values: Record<string, string | number>) => {
    const key = knownKey(template);
    return lookup.has(key) ? lookup.translate(key, values) : null;
  };

  const whole = say(english, numbersIn(english));
  if (whole !== null) return whole;

  // "Ana suggested other dates: 5 Feb 2027 – 5 Mar 2027, and a straight…"
  const dates = english.match(
    /^(.+) suggested other dates: (.+?) – (\d+ \w+ \d+)(.*)$/,
  );
  if (dates) {
    const [, name = "", from = "", to = "", rest = ""] = dates;
    const checkIn = isoDate(from);
    const checkOut = isoDate(to);
    if (checkIn && checkOut) {
      const text = say(`{name} suggested other dates: {dates}${rest}`, {
        name,
        dates: lookup.stay(checkIn, checkOut),
      });
      if (text !== null) return text;
    }
  }

  const offer = english.match(/^(.+) (suggested (?:settling|a straight) .+)$/);
  if (offer) {
    const [, name = "", rest = ""] = offer;
    const text = say(`{name} ${rest}`, { name });
    if (text !== null) return text;
  }

  // "The home in Lisbon is taken on some of those dates."
  const home = english.match(/^The home in (.+) ((?:takes|is taken) .+)$/);
  if (home) {
    const [, name = "", rest = ""] = home;
    const text = say(`The home in {name} ${rest}`, {
      name,
      ...numbersIn(rest),
    });
    if (text !== null) return text;
  }

  // "This swap is already cancelled.": the page shows which after a refresh.
  if (/^This request is already \w+\.$/.test(english)) {
    return say("This request is already answered or closed.", {}) ?? english;
  }
  if (/^This swap is already \w+\.$/.test(english)) {
    return say("This swap is already closed.", {}) ?? english;
  }

  // What is missing, then why it can't be.
  const reason = english.match(/^(.+\.) (Your home (?:is|becomes) public.+)$/);
  if (reason) {
    const [, missing = "", why = ""] = reason;
    return [missing, why].map((part) => knownText(part, lookup)).join(" ");
  }

  return english;
}
