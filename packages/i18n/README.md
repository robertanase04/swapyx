# Languages

The texts of the site in English, Romanian, French, German, Italian, Spanish
and Simplified Chinese. One file per language in `messages/`; English is the
source. The mobile app will read the same files. The e-mails have their own
files in `emails/`, so that the browser doesn't load them.

## Adding or changing a text

1. Write it in `messages/en.json`, under the screen it belongs to.
2. Add the same key to the other six files.
3. Use it with `useTranslations("screen")`, or `getTranslations` in an async
   server component.

`pnpm test` fails when a language misses a text, a value (`{name}`) or a
plural form. A key that doesn't exist fails the type check.

Never build a sentence from pieces: word order changes between languages.
Put values inside the text, and use `{count, plural, …}` for amounts.
Numbers, dates and country names come from `useFormatter` and `Intl`.

## Texts written in the packages

Rules (`DomainError`), form checks, automatic messages in conversations and
points history stay in English in `packages/*`: they are thrown or stored
before anyone knows who will read them. They are translated where they are
shown, with `useKnown()` or `getKnown()` in the web app, from the `known`
part of the messages. The key is the English text in lower case, with `n`
for each number: "Add at least 5 photos." is `add_at_least_n_photos`, and
its numbers are `{n}` and `{m}`. Changing an English text changes its key;
`test/known.test.ts` lists every text without a translation.

## Words we keep the same

| English | ro       | fr       | de           | it         | es          | zh   |
| ------- | -------- | -------- | ------------ | ---------- | ----------- | ---- |
| you     | tu       | vous     | du           | tu         | tú          | 你   |
| swap    | schimb   | échange  | Tausch       | scambio    | intercambio | 换房 |
| home    | casă     | logement | Unterkunft\* | casa       | casa        | 房源 |
| host    | gazdă    | hôte     | Gastgeber    | host       | anfitrión   | 房东 |
| stay    | sejur    | séjour   | Aufenthalt   | soggiorno  | estancia    | 住宿 |
| points  | puncte   | points   | Punkte       | punti      | puntos      | 积分 |
| review  | recenzie | avis     | Bewertung    | recensione | reseña      | 评价 |

\* A member's own home is "Zuhause".

Swapyx is for everyone who wants to live somewhere for weeks or months: no
language may say it is "for digital nomads".

## Adding a language

Add its code and name in `src/locales.ts` and its files in `messages/`
and `emails/`. The
menu, the search for countries and the language links pick it up.
