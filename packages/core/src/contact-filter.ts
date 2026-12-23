import { DomainError } from "./errors";

/**
 * Hides ways to reach someone outside Swapyx until an exchange is
 * confirmed: e-mail addresses, phone numbers, links and social handles.
 * Members who agree a stay off the platform lose the protections it gives
 * (verification, the guarantee, reviews), and that is how scams start.
 *
 * It errs toward letting ordinary text through: dates, prices, flat
 * numbers and Wi-Fi speeds must survive. A determined member can still
 * spell a number out in words; moderation catches that, not this.
 */

export const HIDDEN = "[hidden until the swap is confirmed]";

const EMAIL =
  /[\p{L}\p{N}._%+-]+\s*(?:@|\(at\)|\[at\])\s*[\p{L}\p{N}-]+(?:\s*(?:\.|\(dot\)|\[dot\])\s*[\p{L}\p{N}-]+)+/giu;

const URL =
  /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|me|co|app|ro|de|fr|es|it|uk|pt|nl|ly|gl|link|page)(?:\/\S*)?\b/gi;

/** "@name" handles, but not an e-mail (already gone by now). */
const HANDLE = /(^|[\s(])@[a-z0-9_.]{3,30}\b/gi;

/** Apps people move to, followed by something that looks like an id. */
const APP_HANDLE =
  /\b(?:whats\s?app|telegram|signal|viber|insta(?:gram)?|snap(?:chat)?|wechat|line|skype|messenger)\b\s*[:\-]?\s*[+@]?[\w.-]*\d[\w.-]*/gi;

/** A run of digits with phone-like separators. Checked for length below. */
const PHONE_CANDIDATE = /\+?\(?\d[\d\s().\-/]{6,}\d/g;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_RANGE =
  /^\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\s*-\s*\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?$/;

function looksLikePhone(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (ISO_DATE.test(trimmed) || DATE_RANGE.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  // Real numbers have 8 to 15 digits (E.164). Fewer is a price or a code.
  if (digits.length < 8 || digits.length > 15) return false;
  // Two dates like 2027-03-01 2027-04-12 are 16 digits and stop above;
  // a single date with dots (01.03.2027) is 8 digits: let it through.
  if (/^\d{1,2}[./]\d{1,2}[./]\d{4}$/.test(trimmed)) return false;
  return true;
}

export function redactContactInfo(
  text: string,
  replacement: string = HIDDEN,
): {
  text: string;
  redacted: boolean;
} {
  let redacted = false;
  const hide = () => {
    redacted = true;
    return replacement;
  };

  let result = text
    .replace(EMAIL, hide)
    .replace(URL, hide)
    .replace(APP_HANDLE, hide)
    .replace(HANDLE, (_match, lead: string) => {
      redacted = true;
      return `${lead}${replacement}`;
    });

  result = result.replace(PHONE_CANDIDATE, (match) =>
    looksLikePhone(match) ? hide() : match,
  );

  return { text: result, redacted };
}

/** For texts every member can read, or anyone on the web. */
export function refuseContactInfo(texts: (string | null | undefined)[]) {
  if (texts.some((text) => text && redactContactInfo(text).redacted)) {
    throw new DomainError(
      "INVALID",
      "Leave out e-mail addresses, phone numbers, links and social names. You can share them once a swap is confirmed.",
    );
  }
}
