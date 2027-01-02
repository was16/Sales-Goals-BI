import { describe, expect, it } from "vitest";
import {
  companyDetailsSchema,
  createOrganizationSchema,
  setCurrencySchema,
  setTimeZoneSchema,
} from "@/server/organizations/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const settings = { currency: "BRL", timeZone: "America/Sao_Paulo" };

describe("createOrganizationSchema", () => {
  it("trims names", () => {
    const input = { name: "  Aurora ", displayName: " Ana ", ...settings };
    expect(createOrganizationSchema.parse(input)).toEqual({
      name: "Aurora",
      displayName: "Ana",
      ...settings,
    });
  });

  it.each([
    ["a", false],
    [" a ", false],
    ["ab", true],
    ["a".repeat(80), true],
    ["a".repeat(81), false],
  ])("checks the length of %j", (name, valid) => {
    const accepts = (names: { name: string; displayName: string }) =>
      createOrganizationSchema.safeParse({ ...names, ...settings }).success;
    expect(accepts({ name, displayName: "Ana" })).toBe(valid);
    expect(accepts({ name: "Aurora", displayName: name })).toBe(valid);
  });

  it("requires both settings", () => {
    const result = createOrganizationSchema.safeParse({ name: "Aurora", displayName: "Ana" });
    expect(result.error?.issues.map(({ path, message }) => [path[0], message])).toEqual([
      ["currency", "Choose a currency."],
      ["timeZone", "Choose a time zone from the list."],
    ]);
  });
});

describe("settings schemas", () => {
  it.each([
    ["USD", true],
    ["BRL", true],
    ["EUR", true],
    ["", false],
    ["GBP", false],
  ])("checks the currency %j", (currency, valid) => {
    expect(setCurrencySchema.safeParse({ organizationId, currency }).success).toBe(valid);
  });

  it.each([
    ["UTC", true],
    // Node.js does not list this one, but Postgres accepts it.
    ["Asia/Kolkata", true],
    ["", false],
    ["a".repeat(65), false],
  ])("checks the time zone %j", (timeZone, valid) => {
    expect(setTimeZoneSchema.safeParse({ organizationId, timeZone }).success).toBe(valid);
  });
});

describe("companyDetailsSchema", () => {
  const details = {
    organizationId,
    name: "Aurora",
    legalName: "",
    taxId: "",
    email: "",
    phone: "",
    website: "",
  };
  const problem = (change: Partial<typeof details>) => {
    const result = companyDetailsSchema.safeParse({ ...details, ...change });
    return result.success ? null : result.error.issues.map(({ message }) => message)[0];
  };

  it("trims, and turns what is empty into null", () => {
    const input = { ...details, name: " Aurora ", legalName: " Aurora Ltda ", phone: "  " };
    expect(companyDetailsSchema.parse(input)).toEqual({
      organizationId,
      name: "Aurora",
      legalName: "Aurora Ltda",
      taxId: null,
      email: null,
      phone: null,
      website: null,
    });
  });

  it.each<Partial<typeof details>>([
    { name: "a".repeat(80) },
    { legalName: "a".repeat(120) },
    { taxId: "a".repeat(40) },
    { email: "hello@aurora.example" },
    { phone: "+55 (11) 5555-01.00" },
    { phone: "1".repeat(30) },
    { website: "http://aurora.example" },
    { website: "HTTPS://aurora.example/a?b=c#d" },
    { website: `https://a.example/${"a".repeat(182)}` },
  ])("accepts %j", (change) => {
    expect(problem(change)).toBeNull();
  });

  it.each<[Partial<typeof details>, string]>([
    [{ name: "" }, "Use at least 2 characters."],
    [{ name: "a".repeat(81) }, "Use at most 80 characters."],
    [{ legalName: "a".repeat(121) }, "Use at most 120 characters."],
    [{ taxId: "a".repeat(41) }, "Use at most 40 characters."],
    [{ email: "hello" }, "Enter a valid email address."],
    [{ email: "a b@aurora.example" }, "Enter a valid email address."],
    [{ email: `${"a".repeat(250)}@b.example` }, "Use at most 254 characters."],
    [{ phone: "555 ext 1" }, "Use only digits, spaces and + ( ) . -"],
    [{ phone: "+ ()" }, "Enter at least one digit."],
    [{ phone: "1".repeat(31) }, "Use at most 30 characters."],
    [{ website: "aurora.example" }, "Start with http:// or https://."],
    [{ website: "javascript:alert(1)" }, "Start with http:// or https://."],
    [{ website: "https:aurora.example" }, "Start with http:// or https://."],
    [{ website: "https://aurora.example/a b" }, "Start with http:// or https://."],
    [{ website: `https://a.example/${"a".repeat(183)}` }, "Use at most 200 characters."],
  ])("refuses %j", (change, message) => {
    expect(problem(change)).toBe(message);
  });
});
