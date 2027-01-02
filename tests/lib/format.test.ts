import { describe, expect, it } from "vitest";
import { createFormat } from "@/lib/format";
import { parseGoal } from "@/lib/goal-shares";
import { amountSchema } from "@/server/amount";
import { commonTexts } from "@/texts/common";

const en = createFormat("en");
const pt = createFormat("pt-BR");
/** Between the symbol and the amount in Portuguese, as the browser gives it. */
const S = "\u00a0";

it("is the same object every time, so that a hook can depend on its functions", () => {
  expect(createFormat("en")).toBe(en);
  expect(createFormat("pt-BR")).toBe(pt);
});

describe("amounts", () => {
  it.each([
    [50000, "USD", "$50,000.00", `US$${S}50.000,00`],
    [50000, "BRL", "R$50,000.00", `R$${S}50.000,00`],
    [50000, "EUR", "€50,000.00", `€${S}50.000,00`],
    [0, "BRL", "R$0.00", `R$${S}0,00`],
    [-1499.9, "BRL", "-R$1,499.90", `-R$${S}1.499,90`],
    [-0.5, "USD", "-$0.50", `-US$${S}0,50`],
  ] as const)("%d in %s", (amount, currency, english, portuguese) => {
    expect(en.money(amount, currency)).toBe(english);
    expect(pt.money(amount, currency)).toBe(portuguese);
  });

  it.each([
    [0, "BRL", "R$0", `R$${S}0`],
    [950, "BRL", "R$950", `R$${S}950`],
    [2500, "BRL", "R$2.5K", `R$${S}2,5${S}mil`],
    [1050, "BRL", "R$1.05K", `R$${S}1,05${S}mil`],
    [10000, "BRL", "R$10K", `R$${S}10${S}mil`],
    [12500, "USD", "$12.5K", `US$${S}12,5${S}mil`],
    [12500, "EUR", "€12.5K", `€${S}12,5${S}mil`],
    [-20000, "BRL", "-R$20K", `-R$${S}20${S}mil`],
    [1200000, "BRL", "R$1.2M", `R$${S}1,2${S}mi`],
  ] as const)("%d in %s, short", (amount, currency, english, portuguese) => {
    expect(en.shortMoney(amount, currency)).toBe(english);
    expect(pt.shortMoney(amount, currency)).toBe(portuguese);
  });
});

it.each([
  [0, "0.00%", "0,00%"],
  [75.2, "75.20%", "75,20%"],
  [-0.56, "-0.56%", "-0,56%"],
  [1250.5, "1,250.50%", "1.250,50%"],
])("the percentage %d", (percent, english, portuguese) => {
  expect(en.percent(percent)).toBe(english);
  expect(pt.percent(percent)).toBe(portuguese);
});

it.each([
  [0, "0", "0"],
  [1042, "1,042", "1.042"],
  [-1042, "-1,042", "-1.042"],
  [1234567, "1,234,567", "1.234.567"],
])("the count %d", (count, english, portuguese) => {
  expect(en.count(count)).toBe(english);
  expect(pt.count(count)).toBe(portuguese);
});

// Whatever the time zone of the server.
describe("dates", () => {
  it.each([
    ["2026-12-26", "Dec 26, 2026", "26 de dez. de 2026"],
    ["2027-01-01", "Jan 1, 2027", "1 de jan. de 2027"],
  ])("the day %s", (day, english, portuguese) => {
    expect(en.day(day)).toBe(english);
    expect(pt.day(day)).toBe(portuguese);
  });

  it("the whole day, with its weekday", () => {
    expect(en.longDay("2026-12-26")).toBe("Saturday, December 26, 2026");
    expect(pt.longDay("2026-12-26")).toBe("sábado, 26 de dezembro de 2026");
  });

  it.each([
    ["2026-12", "December 2026", "dezembro de 2026"],
    ["2027-01", "January 2027", "janeiro de 2027"],
  ])("the month %s", (month, english, portuguese) => {
    expect(en.month(month)).toBe(english);
    expect(pt.month(month)).toBe(portuguese);
  });
});

it.each([
  [[], "", ""],
  [["a"], "a", "a"],
  [["a", "b"], "a and b", "a e b"],
  [["a", "b", "c"], "a, b and c", "a, b e c"],
])("the list %j", (items, english, portuguese) => {
  expect(en.list(items)).toBe(english);
  expect(pt.list(items)).toBe(portuguese);
});

it("the places of the podium", () => {
  expect([1, 2, 3].map(commonTexts.en.place)).toEqual(["1st", "2nd", "3rd"]);
  expect([1, 2, 3].map(commonTexts["pt-BR"].place)).toEqual(["1º", "2º", "3º"]);
});

describe("reading an amount does not follow the language", () => {
  it.each(["50000,00", "50.000,00", "50.000"])("refuses %s", (text) => {
    expect(amountSchema.safeParse(text).success).toBe(false);
    expect(parseGoal(text)).toHaveProperty("error");
  });

  it("accepts 50000.00", () => {
    expect(amountSchema.parse("50000.00")).toBe(50000);
    expect(parseGoal("50000.00")).toEqual({ cents: 5_000_000 });
  });
});
