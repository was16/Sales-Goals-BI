// How dates, numbers, amounts and lists look in each language.
import type { Language } from "@/lib/language";
import type { Currency } from "@/lib/money";

export type Format = {
  /** For example, "R$50,000.00". */
  money: (amount: number, currency: Currency) => string;
  /** For the axis of a chart. For example, "R$10K". */
  shortMoney: (amount: number, currency: Currency) => string;
  /** For example, "75.20%". */
  percent: (percent: number) => string;
  /** Of a "YYYY-MM-DD" day. For example, "Dec 26, 2026". */
  day: (day: string) => string;
  /** For example, "Saturday, December 26, 2026". */
  longDay: (day: string) => string;
  /** Of a "YYYY-MM" month. For example, "December 2026". */
  month: (month: string) => string;
  /** For example, "1,042". */
  count: (count: number) => string;
  /** For example, "a, b and c". */
  list: (items: readonly string[]) => string;
};

/** Makes each formatter only once, and only when it is used. */
function remember<Key, Value>(make: (key: Key) => Value) {
  const made = new Map<Key, Value>();
  return (key: Key) => {
    const value = made.get(key) ?? make(key);
    made.set(key, value);
    return value;
  };
}

function makeFormat(language: Language): Format {
  const locale = language === "en" ? "en-US" : language;
  const date = remember(
    (kind: "day" | "longDay" | "month") =>
      new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        ...{
          day: { dateStyle: "medium" } as const,
          longDay: { dateStyle: "full" } as const,
          month: { month: "long", year: "numeric" } as const,
        }[kind],
      }),
  );
  const money = remember(
    (currency: Currency) => new Intl.NumberFormat(locale, { style: "currency", currency }),
  );
  const shortMoney = remember(
    (currency: Currency) =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        notation: "compact",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }),
  );
  const number = remember(
    (decimals: number) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
  );
  // American lists have a comma before "and". The sentences of the app do not.
  const list = remember((listLocale: string) => new Intl.ListFormat(listLocale));

  const at = (day: string) => new Date(`${day}T00:00:00Z`);
  return {
    money: (amount, currency) => money(currency).format(amount),
    shortMoney: (amount, currency) => shortMoney(currency).format(amount),
    percent: (percent) => `${number(2).format(percent)}%`,
    day: (day) => date("day").format(at(day)),
    longDay: (day) => date("longDay").format(at(day)),
    month: (month) => date("month").format(at(`${month}-01`)),
    count: (count) => number(0).format(count),
    list: (items) => list(language === "en" ? "en-GB" : language).format(items),
  };
}

/** The same object for each language, so its functions can be dependencies of a hook. */
export const createFormat = remember(makeFormat);
