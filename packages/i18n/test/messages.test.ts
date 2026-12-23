import { readFileSync } from "node:fs";
import {
  parse,
  TYPE,
  type MessageFormatElement,
} from "@formatjs/icu-messageformat-parser";
import { describe, expect, it } from "vitest";
import { locales, matchLocale } from "../src";

type Tree = { [key: string]: string | Tree };

/** The site's texts and the e-mails', which the browser never loads. */
function load(locale: string): Map<string, string> {
  const flat = new Map<string, string>();
  const walk = (tree: Tree, path: string) => {
    for (const [key, value] of Object.entries(tree)) {
      const at = path ? `${path}.${key}` : key;
      if (typeof value === "string") flat.set(at, value);
      else walk(value, at);
    }
  };
  for (const folder of ["messages", "emails"]) {
    const file = new URL(`../${folder}/${locale}.json`, import.meta.url);
    walk(JSON.parse(readFileSync(file, "utf8")) as Tree, folder);
  }
  return flat;
}

/** The values and tags a text needs, and the plural forms it gives. */
function inspect(text: string) {
  const values = new Set<string>();
  const plurals: string[][] = [];
  const walk = (elements: MessageFormatElement[]) => {
    for (const element of elements) {
      if (element.type === TYPE.literal || element.type === TYPE.pound)
        continue;
      values.add(
        element.type === TYPE.tag ? `<${element.value}>` : element.value,
      );
      if (element.type === TYPE.tag) walk(element.children);
      if (element.type === TYPE.plural || element.type === TYPE.select) {
        if (element.type === TYPE.plural) {
          plurals.push(Object.keys(element.options));
        }
        for (const option of Object.values(element.options)) walk(option.value);
      }
    }
  };
  walk(parse(text));
  return { values: [...values].sort(), plurals };
}

const english = load("en");

describe.each(locales)("%s", (locale) => {
  const messages = load(locale);

  it("has the same texts as English", () => {
    expect([...messages.keys()].sort()).toEqual([...english.keys()].sort());
    const empty = [...messages].filter(([, text]) => !text.trim());
    expect(empty).toEqual([]);
  });

  it("uses the same values and tags as English", () => {
    for (const [key, text] of messages) {
      expect({ key, values: inspect(text).values }).toEqual({
        key,
        values: inspect(english.get(key)!).values,
      });
    }
  });

  it("gives every plural form of the language", () => {
    const forms = new Intl.PluralRules(locale).resolvedOptions()
      .pluralCategories;
    for (const [key, text] of messages) {
      for (const given of inspect(text).plurals) {
        const words = given.filter((form) => !form.startsWith("="));
        expect({ key, forms: words.sort() }).toEqual({
          key,
          forms: [...forms].sort(),
        });
      }
    }
  });
});

describe("matchLocale", () => {
  it("picks the visitor's favourite language that we have", () => {
    expect(matchLocale("fr-CA,fr;q=0.9,en;q=0.8")).toBe("fr");
    expect(matchLocale("pt-BR,pt;q=0.9,es;q=0.7,en;q=0.5")).toBe("es");
    expect(matchLocale("en;q=0.5, ro")).toBe("ro");
    expect(matchLocale("zh-TW")).toBe("zh");
  });

  it("finds nothing in a missing, foreign or refused language", () => {
    expect(matchLocale(null)).toBeNull();
    expect(matchLocale("ja,*;q=0.5")).toBeNull();
    expect(matchLocale("de;q=0")).toBeNull();
  });
});
