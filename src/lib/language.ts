/** The languages of the app. */
export const LANGUAGES = ["en", "pt-BR"] as const;
export type Language = (typeof LANGUAGES)[number];

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some((language) => language === value);

/** "pt" also stands for "pt-PT" and "pt-BR". The header does not care about capitals. */
const primaryTag = (tag: string) => tag.trim().split("-")[0].toLowerCase();

/** One item of Accept-Language, such as "pt-BR;q=0.9". Without a valid weight, it does not count. */
function readItem(item: string) {
  const [tag, ...parameters] = item.split(";");
  const weight = parameters.map((text) => text.trim()).find((text) => /^q=/i.test(text));
  if (weight === undefined) return { tag: primaryTag(tag), q: 1 };
  const isValid = /^q=(0(\.\d*)?|1(\.0*)?)$/i.test(weight);
  return { tag: primaryTag(tag), q: isValid ? Number(weight.slice("q=".length)) : 0 };
}

/** The first language that the browser prefers and the app has. */
export function preferredLanguage(header: string | null): Language {
  const tags = (header ?? "")
    .split(",")
    .map(readItem)
    .filter(({ q }) => q > 0)
    // Sorting keeps the order of ties.
    .sort((a, b) => b.q - a.q)
    .map(({ tag }) => tag);
  for (const tag of tags) {
    const language = LANGUAGES.find((known) => primaryTag(known) === tag);
    if (language) return language;
  }
  return "en";
}
