import {
  defaultLocale,
  htmlLang,
  isLocale,
  knownText,
  type Locale,
} from "@swapyx/i18n";
import de from "@swapyx/i18n/emails/de.json";
import en from "@swapyx/i18n/emails/en.json";
import es from "@swapyx/i18n/emails/es.json";
import fr from "@swapyx/i18n/emails/fr.json";
import it from "@swapyx/i18n/emails/it.json";
import ro from "@swapyx/i18n/emails/ro.json";
import zh from "@swapyx/i18n/emails/zh.json";
import deSite from "@swapyx/i18n/messages/de.json";
import enSite from "@swapyx/i18n/messages/en.json";
import esSite from "@swapyx/i18n/messages/es.json";
import frSite from "@swapyx/i18n/messages/fr.json";
import itSite from "@swapyx/i18n/messages/it.json";
import roSite from "@swapyx/i18n/messages/ro.json";
import zhSite from "@swapyx/i18n/messages/zh.json";
import { createTranslator } from "use-intl/core";

type EmailMessages = typeof en;

const emails: Record<Locale, EmailMessages> = { en, ro, fr, de, it, es, zh };
const known: Record<Locale, Record<string, string>> = {
  en: enSite.known,
  ro: roSite.known,
  fr: frSite.known,
  de: deSite.known,
  it: itSite.known,
  es: esSite.known,
  zh: zhSite.known,
};

/** What an e-mail is written with: texts, dates and money in one language. */
export type Words = {
  locale: Locale;
  /** For the html element. */
  lang: string;
  t: ReturnType<typeof createTranslator<EmailMessages>>;
  /** "Fri, 5 Feb 2027", for a YYYY-MM-DD date. */
  date: (value: string) => string;
  /** "5 February 2027", inside a sentence. */
  longDate: (value: string) => string;
  /** "23 December 2026 at 14:05:09 EET", in Romania, where we are. */
  moment: (value: Date) => string;
  /** "€40.70", for an amount in euro cents. */
  euros: (cents: number) => string;
};

function build(locale: Locale): Words {
  // Day before month in English too: most members are in Europe.
  const tag = locale === "en" ? "en-GB" : locale;
  const longDate = new Intl.DateTimeFormat(tag, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const date = new Intl.DateTimeFormat(tag, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const moment = new Intl.DateTimeFormat(tag, {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Europe/Bucharest",
    timeZoneName: "short",
  });
  const euros = new Intl.NumberFormat(locale === "en" ? "en-IE" : locale, {
    style: "currency",
    currency: "EUR",
  });
  return {
    locale,
    lang: htmlLang(locale),
    t: createTranslator({ locale, messages: emails[locale], timeZone: "UTC" }),
    date: (value) => date.format(new Date(`${value}T00:00:00Z`)),
    longDate: (value) => longDate.format(new Date(`${value}T00:00:00Z`)),
    moment: (value) => moment.format(value),
    euros: (cents) => euros.format(cents / 100),
  };
}

const built = new Map<Locale, Words>();

/** English for a language we don't have. */
export function wordsIn(language: string | null | undefined): Words {
  const locale = isLocale(language) ? language : defaultLocale;
  let words = built.get(locale);
  if (!words) {
    words = build(locale);
    built.set(locale, words);
  }
  return words;
}

/** A text the packages wrote in English, such as why an ID was refused. */
export function knownTextIn(locale: Locale, english: string): string {
  const messages = known[locale];
  const t = createTranslator({ locale, messages });
  return knownText(english, {
    has: (key) => key in messages,
    translate: (key, values) => t(key, values),
    stay: (checkIn, checkOut) => `${checkIn} – ${checkOut}`,
  });
}
