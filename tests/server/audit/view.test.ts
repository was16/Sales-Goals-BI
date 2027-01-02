import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Language } from "@/lib/language";
import { ACTIONS_BY_SUBJECT } from "@/server/audit/schema";
import { groupByDay, toEntry, type EntryRow } from "@/server/audit/view";
import { auditTexts } from "@/texts/audit";

const seller_id = "a1000000-0000-0000-0000-000000000003";
const token_id = "a4000000-0000-0000-0000-000000000001";

const entry = (row: Partial<EntryRow>, language: Language = "en") =>
  toEntry(
    {
      id: "e1",
      action: "tv.link_ended",
      payload: {},
      day: "2026-12-28",
      time: "14:05",
      author_kind: "member",
      author_name: "Marta",
      seller_name: "Ana",
      token_label: null,
      ...row,
    },
    language,
  );

// The payloads are the ones that the functions of the migrations write.
const sale = { number: 12, seller_id, day: "2026-12-05", currency: "BRL", amount: 1499.9 };
const saleReturn = { sale_number: 12, seller_id, day: "2026-12-06", currency: "BRL", amount: 200 };
const product = { name: "Installation", code: "INSTALL", price: 420 };
const goal = { period: "2026-12-01", seller_id, currency: "USD", old_amount: null, new_amount: null };
const date = { day: "2026-12-25", name: "Christmas", kind: "day_off", repeats: true };
const tv = { show_ranking: true, show_company: true, show_amounts: false, ranking_order: "goal" };

const cases: [action: string, payload: object, text: string, changes?: string[]][] = [
  ["sale.recorded", sale, "Recorded sale #12 of Ana: R$1,499.90."],
  [
    "sale.recorded",
    { ...sale, external_id: "ORDER-1042", token_id },
    "Recorded sale #12 of Ana: R$1,499.90. Number in the other system: ORDER-1042.",
  ],
  [
    "sale.recorded",
    {
      ...sale,
      items: [
        { name: "Decor plan, 6 months", price: 1190, list_price: 1190 },
        { name: "Installation", price: 309.9, list_price: 420 },
      ],
      external_id: "ORDER-1042",
      token_id,
    },
    "Recorded sale #12 of Ana: R$1,499.90. Products: Decor plan, 6 months; Installation. Number in the other system: ORDER-1042.",
  ],
  ["sale.canceled", sale, "Canceled sale #12 of Ana, from Dec 5, 2026: R$1,499.90."],
  ["return.recorded", saleReturn, "Recorded a return of sale #12 of Ana: R$200.00."],
  [
    "return.recorded",
    { ...saleReturn, items: [{ name: "Home consultation", price: 200 }], fee: 50 },
    "Recorded a return of sale #12 of Ana: R$200.00. Products: Home consultation. Fee: R$50.00.",
  ],
  [
    "return.recorded",
    { ...saleReturn, items: [{ name: "Home consultation", price: 200 }], fee: 0 },
    "Recorded a return of sale #12 of Ana: R$200.00. Products: Home consultation.",
  ],
  ["return.canceled", saleReturn, "Canceled a return of sale #12 of Ana, from Dec 6, 2026: R$200.00."],
  [
    "product.created",
    { ...product, currency: "BRL" },
    "Created the product Installation, code INSTALL: R$420.00.",
  ],
  [
    "product.updated",
    { currency: "BRL", old: product, new: { name: "Setup", code: "SETUP", price: 450.5 } },
    "Changed the product Installation.",
    ["Name: Installation → Setup", "Code: INSTALL → SETUP", "Price: R$420.00 → R$450.50"],
  ],
  [
    "product.updated",
    { currency: "BRL", old: product, new: { ...product, price: 450 } },
    "Changed the product Installation.",
    ["Price: R$420.00 → R$450.00"],
  ],
  ["product.archived", { name: "Installation", code: "INSTALL" }, "Archived the product Installation."],
  ["product.restored", { name: "Installation", code: "INSTALL" }, "Restored the product Installation."],
  [
    "goal.created",
    { ...goal, new_amount: 40000.5 },
    "Set the goal of Ana for December 2026.",
    ["Goal: None → $40,000.50"],
  ],
  [
    "goal.created",
    { ...goal, seller_id: null, new_amount: 100000 },
    "Set the goal of the company for December 2026.",
    ["Goal: None → $100,000.00"],
  ],
  [
    "goal.updated",
    { ...goal, old_amount: 40000.5, new_amount: 45000 },
    "Changed the goal of Ana for December 2026.",
    ["Goal: $40,000.50 → $45,000.00"],
  ],
  [
    "goal.updated",
    { ...goal, seller_id: null, old_amount: 1, new_amount: 2 },
    "Changed the goal of the company for December 2026.",
    ["Goal: $1.00 → $2.00"],
  ],
  [
    "goal.removed",
    { ...goal, old_amount: 45000 },
    "Removed the goal of Ana for December 2026.",
    ["Goal: $45,000.00 → None"],
  ],
  [
    "goal.removed",
    { ...goal, seller_id: null, old_amount: 45000 },
    "Removed the goal of the company for December 2026.",
    ["Goal: $45,000.00 → None"],
  ],
  [
    "permissions.changed",
    // The last two ended, and old entries still have them.
    { old: ["view_members", "record_sales", "view_goals"], new: [] },
    "Changed the permissions of Ana.",
    ["Permissions: Record own sales, Goals, Members → None"],
  ],
  [
    "member.name_changed",
    { old: "Ana", new: "Ana Souza" },
    "Changed their own name.",
    ["Name: Ana → Ana Souza"],
  ],
  [
    "organization.details_changed",
    {
      old: { name: "Aurora", phone: null, website: "https://old.example" },
      new: { name: "Aurora Home", phone: "+55 11 5555-0100", website: null },
    },
    "Changed the company details.",
    [
      "Company name: Aurora → Aurora Home",
      "Phone: None → +55 11 5555-0100",
      "Website: https://old.example → None",
    ],
  ],
  [
    "organization.details_changed",
    { old: { legal_name: null, tax_id: "1", email: null }, new: { legal_name: "A Ltda", tax_id: "2", email: "a@b.example" } },
    "Changed the company details.",
    ["Legal name: None → A Ltda", "Tax ID: 1 → 2", "Contact email: None → a@b.example"],
  ],
  [
    "organization.currency_changed",
    { old: "BRL", new: "USD" },
    "Changed the currency.",
    ["Currency: BRL → USD"],
  ],
  [
    "organization.time_zone_changed",
    { old: "UTC", new: "America/Sao_Paulo" },
    "Changed the time zone.",
    ["Time zone: UTC → America/Sao_Paulo"],
  ],
  [
    "organization.work_week_changed",
    { old: [1, 2], new: [1, 7] },
    "Changed the working days of the week.",
    ["Working days: Monday, Tuesday → Monday, Sunday"],
  ],
  [
    "calendar_date.added",
    date,
    "Added Christmas to the calendar, on Dec 25, 2026, every year: day off.",
  ],
  [
    "calendar_date.added",
    { day: "2026-12-26", name: "Stock count", kind: "work_day", repeats: false },
    "Added Stock count to the calendar, on Dec 26, 2026: working day.",
  ],
  [
    "calendar_date.removed",
    date,
    "Removed Christmas from the calendar, on Dec 25, 2026, every year: day off.",
  ],
  [
    "calendar_date.removed",
    { ...date, repeats: false, kind: "work_day" },
    "Removed Christmas from the calendar, on Dec 25, 2026: working day.",
  ],
  ["token.created", { label: "Store system" }, "Created the webhook token Store system."],
  ["token.revoked", { label: "Store system" }, "Revoked the webhook token Store system."],
  [
    "tv.settings_changed",
    {
      old: tv,
      new: { show_ranking: false, show_company: false, show_amounts: true, ranking_order: "net" },
    },
    "Changed what the TV link shows.",
    ["Ranking: On → Off", "Company: On → Off", "Amounts: Off → On", "Order: % of goal → Net amount"],
  ],
  [
    "tv.settings_changed",
    { old: tv, new: { ...tv, show_amounts: true } },
    "Changed what the TV link shows.",
    ["Amounts: Off → On"],
  ],
  ["tv.link_created", { replaced: false }, "Created a TV link."],
  [
    "tv.link_created",
    { replaced: true },
    "Created a new TV link, which replaced the previous one.",
  ],
  ["tv.link_ended", {}, "Turned off the TV link."],
  [
    "access.refused",
    { target: "create_product", by: "seller" },
    "Tried to create a product. It was blocked.",
  ],
  [
    "access.refused",
    { target: "dashboard", by: "outsider" },
    "Tried to see the dashboard. It was blocked.",
  ],
  [
    "access.refused",
    { target: "goals", operation: "update", by: "seller" },
    "Tried to change goals directly in the database. It was blocked.",
  ],
  [
    "tv.amounts_refused",
    {},
    "Tried to see the hidden amounts with the TV link. It was blocked.",
  ],
];

describe("toEntry, the text", () => {
  it.each(cases)("%s %j", (action, payload, text, changes = []) => {
    const result = entry({ action, payload });
    expect(result.text).toBe(text);
    expect(result.changes.map(({ label, before, after }) => `${label}: ${before} → ${after}`)).toEqual(
      changes,
    );
    expect(JSON.stringify(result)).not.toMatch(/a[14]000000-/);
  });

  it("covers every action", () => {
    expect(new Set(cases.map(([action]) => action))).toEqual(
      new Set(Object.values(ACTIONS_BY_SUBJECT).flat()),
    );
  });

  it.each([
    ["an unknown action", "sale.merged", sale],
    ["the name of a property of every object", "constructor", {}],
    ["a payload without a field", "sale.recorded", { number: 12 }],
    ["a payload with another type", "goal.created", { ...goal, new_amount: "100" }],
    ["an unknown permission", "permissions.changed", { old: [], new: ["fly"] }],
    ["a sale without a seller", "sale.recorded", { ...sale, seller_id: null }],
    ["no payload", "tv.link_created", null],
  ])("%s has its technical name", (_, action, payload) => {
    expect(entry({ action, payload })).toMatchObject({ text: action, changes: [] });
  });

  it("says when the seller is not found", () => {
    expect(entry({ action: "sale.recorded", payload: sale, seller_name: null }).text).toBe(
      "Recorded sale #12 of Unknown person: R$1,499.90.",
    );
    expect(
      entry({ action: "goal.created", payload: { ...goal, new_amount: 1 }, seller_name: null }).text,
    ).toBe("Set the goal of Unknown person for December 2026.");
  });
});

const S = "\u00a0";
const portuguese: [action: string, payload: object, text: string, changes?: string[]][] = [
  [
    "sale.recorded",
    { ...sale, items: [{ name: "Entrega" }, { name: "Vaso" }], external_id: "ORDER-1042" },
    `Registrou a venda #12 de Ana: R$${S}1.499,90. Produtos: Entrega; Vaso. Número no outro sistema: ORDER-1042.`,
  ],
  ["sale.canceled", sale, `Cancelou a venda #12 de Ana, do dia 5 de dez. de 2026: R$${S}1.499,90.`],
  [
    "return.recorded",
    { ...saleReturn, items: [{ name: "Entrega" }], fee: 50 },
    `Registrou uma devolução da venda #12 de Ana: R$${S}200,00. Produtos: Entrega. Taxa: R$${S}50,00.`,
  ],
  [
    "return.canceled",
    saleReturn,
    `Cancelou uma devolução da venda #12 de Ana, do dia 6 de dez. de 2026: R$${S}200,00.`,
  ],
  [
    "product.created",
    { ...product, currency: "BRL" },
    `Criou o produto Installation, código INSTALL: R$${S}420,00.`,
  ],
  [
    "product.updated",
    { currency: "BRL", old: product, new: { name: "Setup", code: "SETUP", price: 450.5 } },
    "Mudou o produto Installation.",
    [
      "Nome: Installation → Setup",
      "Código: INSTALL → SETUP",
      `Preço: R$${S}420,00 → R$${S}450,50`,
    ],
  ],
  ["product.archived", product, "Arquivou o produto Installation."],
  ["product.restored", product, "Restaurou o produto Installation."],
  [
    "goal.created",
    { ...goal, new_amount: 40000.5 },
    "Definiu a meta de Ana para dezembro de 2026.",
    [`Meta: Sem meta → US$${S}40.000,50`],
  ],
  [
    "goal.updated",
    { ...goal, seller_id: null, old_amount: 1, new_amount: 2 },
    "Mudou a meta da empresa para dezembro de 2026.",
    [`Meta: US$${S}1,00 → US$${S}2,00`],
  ],
  [
    "goal.removed",
    { ...goal, old_amount: 45000 },
    "Removeu a meta de Ana para dezembro de 2026.",
    [`Meta: US$${S}45.000,00 → Sem meta`],
  ],
  [
    "permissions.changed",
    { old: ["view_members", "record_sales", "view_goals"], new: [] },
    "Mudou as permissões de Ana.",
    ["Permissões: Registrar as próprias vendas, Metas, Membros → Nenhuma"],
  ],
  ["member.name_changed", { old: "Ana", new: "Ana Souza" }, "Mudou o próprio nome.", ["Nome: Ana → Ana Souza"]],
  [
    "organization.details_changed",
    { old: { name: "Aurora", phone: null }, new: { name: "Aurora Casa", phone: "+55 11 5555-0100" } },
    "Mudou os dados da empresa.",
    ["Nome da empresa: Aurora → Aurora Casa", "Telefone: Vazio → +55 11 5555-0100"],
  ],
  ["organization.currency_changed", { old: "BRL", new: "USD" }, "Mudou a moeda.", ["Moeda: BRL → USD"]],
  [
    "organization.time_zone_changed",
    { old: "UTC", new: "America/Sao_Paulo" },
    "Mudou o fuso horário.",
    ["Fuso horário: UTC → America/Sao_Paulo"],
  ],
  [
    "organization.work_week_changed",
    { old: [], new: [1, 7] },
    "Mudou os dias úteis da semana.",
    ["Dias úteis: Nenhum → Segunda-feira, Domingo"],
  ],
  [
    "calendar_date.added",
    date,
    "Adicionou Christmas ao calendário, em 25 de dez. de 2026, todos os anos: folga.",
  ],
  [
    "calendar_date.removed",
    { ...date, repeats: false, kind: "work_day" },
    "Removeu Christmas do calendário, em 25 de dez. de 2026: dia de trabalho.",
  ],
  ["token.created", { label: "Loja" }, "Criou o token do webhook Loja."],
  ["token.revoked", { label: "Loja" }, "Revogou o token do webhook Loja."],
  [
    "tv.settings_changed",
    {
      old: tv,
      new: { show_ranking: false, show_company: false, show_amounts: true, ranking_order: "net" },
    },
    "Mudou o que o link da TV mostra.",
    [
      "Ranking: Ligado → Desligado",
      "Empresa: Ligado → Desligado",
      "Valores: Desligado → Ligado",
      "Ordem: % da meta → Valor líquido",
    ],
  ],
  ["tv.link_created", { replaced: true }, "Criou um novo link da TV, que substituiu o anterior."],
  ["tv.link_ended", {}, "Desligou o link da TV."],
  [
    "access.refused",
    { target: "goals", operation: "update", by: "seller" },
    "Tentou alterar metas direto no banco de dados. A tentativa foi bloqueada.",
  ],
  [
    "tv.amounts_refused",
    {},
    "Tentou ver os valores ocultos com o link da TV. A tentativa foi bloqueada.",
  ],
];

describe("toEntry, in Portuguese", () => {
  it.each(portuguese)("%s", (action, payload, text, changes = []) => {
    const result = entry({ action, payload }, "pt-BR");
    expect(result.text).toBe(text);
    expect(result.changes.map(({ label, before, after }) => `${label}: ${before} → ${after}`)).toEqual(
      changes,
    );
  });

  it("covers every action", () => {
    expect(portuguese.map(([action]) => action)).toEqual(Object.values(ACTIONS_BY_SUBJECT).flat());
  });

  it("names who has no name, and the days", () => {
    const unknown = { action: "sale.recorded", payload: sale, seller_name: null };
    expect(entry(unknown, "pt-BR").text).toBe(
      `Registrou a venda #12 de Pessoa desconhecida: R$${S}1.499,90.`,
    );
    expect(entry({ author_kind: "outsider" }, "pt-BR").author).toBe("Alguém de fora da empresa");
    const days = ["2026-12-28", "2026-12-27", "2026-12-26"].map((day) => entry({ day }, "pt-BR"));
    expect(groupByDay(days, "2026-12-28", "pt-BR").map(({ title }) => title)).toEqual([
      "Hoje",
      "Ontem",
      "26 de dez. de 2026",
    ]);
  });
});

describe("toEntry, the subject", () => {
  it.each([
    ["sale.recorded", "sales"],
    ["member.name_changed", "members"],
    ["organization.details_changed", "settings"],
    ["tv.link_ended", "tv"],
    ["tv.amounts_refused", "attempts"],
    ["access.refused", "attempts"],
    ["sale.merged", null],
    ["constructor", null],
  ])("%s is of %s", (action, subject) => {
    expect(entry({ action }).subject).toBe(subject);
  });

  it("only a refused attempt is blocked", () => {
    expect(entry({ action: "tv.amounts_refused" }).isBlocked).toBe(true);
    expect(entry({ action: "access.refused" }).isBlocked).toBe(true);
    expect(entry({ action: "tv.link_ended" }).isBlocked).toBe(false);
  });
});

describe("toEntry, what was refused", () => {
  /** Every function that refuses, from the test that compares this list with the database. */
  const functions = [
    ...readFileSync("supabase/tests/attempts.test.sql", "utf8")
      .split("insert into refusing values")[1]
      .split("grant select on refusing")[0]
      .matchAll(/^  \('(\w+)', /gm),
  ].map(([, name]) => name);
  /** Every table, from the types generated by the database. */
  const tables = [
    ...readFileSync("src/types/database.ts", "utf8")
      .split(/^ {8}\},"public": \{/m)[1]
      .split(/^ {10}Views: /m)[0]
      .matchAll(/^ {12,16}(?:\},)?"(\w+)": \{$/gm),
  ].map(([, name]) => name);
  const languages: Language[] = ["en", "pt-BR"];
  const text = (payload: object, language: Language) =>
    entry({ action: "access.refused", payload }, language).text;

  it("finds the 28 functions and the 18 tables", () => {
    expect([functions.length, tables.length]).toEqual([28, 18]);
  });

  it.each(languages)("has a sentence for each of them, in %s, and for nothing else", (language) => {
    const { calls, tables: names } = auditTexts[language].refused;
    expect(Object.keys(calls).sort()).toEqual([...functions].sort());
    expect(Object.keys(names).sort()).toEqual([...tables].sort());
    const sentences = [
      ...functions.map((target) => text({ target }, language)),
      ...tables.flatMap((target) =>
        ["insert", "update", "delete"].map((operation) => text({ target, operation }, language)),
      ),
    ];
    expect(new Set(sentences).size).toBe(28 + 18 * 3);
    // Not the technical name.
    for (const sentence of sentences) expect(sentence).not.toMatch(/_|undefined/);
  });

  it.each(["merge_sales", "constructor"])("shows the technical name of %s", (target) => {
    expect(text({ target }, "en")).toBe(`Tried to use ${target}. It was blocked.`);
    expect(text({ target, operation: "delete" }, "pt-BR")).toBe(
      `Tentou remover ${target} direto no banco de dados. A tentativa foi bloqueada.`,
    );
  });

  it("shows the technical name of the action when the payload is another one", () => {
    expect(text({}, "en")).toBe("access.refused");
    expect(text({ target: "goals", operation: "truncate" }, "en")).toBe("access.refused");
  });
});

describe("groupByDay", () => {
  const on = (id: string, day: string, action = "tv.link_ended") => entry({ id, day, action });
  const group = (today: string, ...entries: ReturnType<typeof entry>[]) =>
    groupByDay(entries, today, "en").map(({ title, entries: inDay }) => [
      title,
      ...inDay.map(({ id }) => id),
    ]);

  it("gives each day its title, and keeps the order", () => {
    expect(
      group(
        "2027-01-01",
        on("1", "2027-01-01"),
        on("2", "2027-01-01"),
        on("3", "2026-12-31"),
        on("4", "2026-12-30"),
      ),
    ).toEqual([
      ["Today", "1", "2"],
      ["Yesterday", "3"],
      ["Dec 30, 2026", "4"],
    ]);
  });

  it("keeps an unknown action in the list", () => {
    expect(group("2026-12-28", on("1", "2026-12-28", "sale.merged"))).toEqual([["Today", "1"]]);
  });

  it("has nothing without entries", () => {
    expect(groupByDay([], "2026-12-28", "en")).toEqual([]);
  });
});

describe("toEntry, the author", () => {
  it.each<[Partial<EntryRow>, string]>([
    [{ author_kind: "member", author_name: "Marta" }, "Marta"],
    [{ author_kind: "webhook", author_name: null, token_label: "Store system" }, "Webhook (Store system)"],
    [{ author_kind: "webhook", author_name: null, token_label: null }, "Webhook"],
    [{ author_kind: "tv", author_name: null }, "TV link"],
    [{ author_kind: "outsider", author_name: null }, "Someone outside the organization"],
    [{ author_kind: "unknown", author_name: null }, "Unknown person"],
    [{ author_kind: "robot", author_name: null }, "Unknown person"],
  ])("%j is %s", (row, author) => {
    expect(entry(row).author).toBe(author);
  });

  it("keeps the id, the day and the time", () => {
    expect(entry({})).toMatchObject({ id: "e1", day: "2026-12-28", time: "14:05" });
  });
});
