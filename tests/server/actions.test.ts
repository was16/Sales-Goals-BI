import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/language", () => ({ getLanguage: vi.fn() }));
vi.mock("@/server/auth/service");
vi.mock("@/server/organizations/service");
vi.mock("@/server/invitations/service");
vi.mock("@/server/goals/service");
vi.mock("@/server/products/service");
vi.mock("@/server/sales/service");
vi.mock("@/server/permissions/service");
vi.mock("@/server/integrations/service");
vi.mock("@/server/calendar/service");
vi.mock("@/server/profile/service");

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Problem } from "@/lib/form-state";
import * as authActions from "@/server/auth/actions";
import * as auth from "@/server/auth/service";
import * as calendarActions from "@/server/calendar/actions";
import * as calendar from "@/server/calendar/service";
import * as goalActions from "@/server/goals/actions";
import * as goals from "@/server/goals/service";
import * as integrationActions from "@/server/integrations/actions";
import * as integrations from "@/server/integrations/service";
import * as invitationActions from "@/server/invitations/actions";
import * as invitations from "@/server/invitations/service";
import { getLanguage } from "@/server/language";
import * as organizationActions from "@/server/organizations/actions";
import * as organizations from "@/server/organizations/service";
import * as permissionActions from "@/server/permissions/actions";
import * as permissions from "@/server/permissions/service";
import * as productActions from "@/server/products/actions";
import * as products from "@/server/products/service";
import * as profileActions from "@/server/profile/actions";
import * as profile from "@/server/profile/service";
import * as salesActions from "@/server/sales/actions";
import * as sales from "@/server/sales/service";
import type { Message } from "@/texts/messages";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

/** What a service refuses, as a message of the form or on a field. */
const refusal = (sentence: Message, field?: string): Problem =>
  field === undefined ? { message: { sentence } } : { errors: { [field]: [{ sentence }] } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getLanguage).mockResolvedValue("en");
});

describe("server actions stop invalid input before the service", () => {
  it("signInAction", async () => {
    const state = await authActions.signInAction({}, form({ email: "nope", password: "" }));
    expect(Object.keys(state.errors ?? {})).toEqual(["email", "password"]);
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("signUpAction, without echoing the password", async () => {
    const state = await authActions.signUpAction({}, form({ email: "ana@example.com", password: "short" }));
    expect(state.errors?.password).toBeDefined();
    expect(state.values).toEqual({ email: "ana@example.com" });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("createOrganizationAction", async () => {
    const state = await organizationActions.createOrganizationAction({}, form({ name: "x" }));
    expect(Object.keys(state.errors ?? {})).toEqual(["name", "displayName", "currency", "timeZone"]);
    expect(organizations.createOrganization).not.toHaveBeenCalled();
  });

  it("setCurrencyAction", async () => {
    const input = { organizationId: "1", currency: "GBP" };
    const state = await organizationActions.setCurrencyAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "currency"]);
    expect(organizations.setCurrency).not.toHaveBeenCalled();
  });

  it("setTimeZoneAction", async () => {
    const input = { organizationId: "1", timeZone: "" };
    const state = await organizationActions.setTimeZoneAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "timeZone"]);
    expect(organizations.setTimeZone).not.toHaveBeenCalled();
  });

  it("saveGoalsAction", async () => {
    const input = { organizationId: "1", month: "2026-13", goals: "x" };
    const state = await goalActions.saveGoalsAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "month", "goals"]);
    expect(goals.saveGoals).not.toHaveBeenCalled();
  });

  it("setCompanyDetailsAction", async () => {
    const input = {
      organizationId: "1",
      name: "A",
      legalName: "",
      taxId: "",
      email: "nope",
      phone: "--",
      website: "aurora.example",
    };
    const state = await organizationActions.setCompanyDetailsAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual([
      "organizationId",
      "name",
      "email",
      "phone",
      "website",
    ]);
    expect(state.values).toEqual(input);
    expect(organizations.setCompanyDetails).not.toHaveBeenCalled();
  });

  it("createInvitationAction", async () => {
    const input = { organizationId: "1", email: "ana@example.com", role: "owner" };
    const state = await invitationActions.createInvitationAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "role"]);
    expect(invitations.createInvitation).not.toHaveBeenCalled();
  });

  it("revokeInvitationAction", async () => {
    await expect(invitationActions.revokeInvitationAction(form({ invitationId: "1" }))).rejects.toThrow();
    expect(invitations.revokeInvitation).not.toHaveBeenCalled();
  });

  it("acceptInvitationAction", async () => {
    const state = await invitationActions.acceptInvitationAction({}, form({ token: "t", displayName: " " }));
    expect(state.errors?.displayName).toBeDefined();
    expect(invitations.acceptInvitation).not.toHaveBeenCalled();
  });

  it.each([
    ["recordSaleAction", ["organizationId", "items", "sellerId"], sales.recordSale],
    ["cancelSaleAction", ["organizationId", "saleId"], sales.cancelSale],
    ["returnSaleAction", ["organizationId", "saleId", "amount", "items"], sales.returnSale],
    ["cancelReturnAction", ["organizationId", "returnId"], sales.cancelReturn],
    ["findSaleAction", ["organizationId", "number"], sales.findSale],
  ] as const)("%s", async (action, fields, service) => {
    const input = {
      organizationId: "1",
      sellerId: "",
      saleId: "1",
      returnId: "1",
      amount: "1,000",
      items: "[]",
      number: "x",
    };
    const state = await salesActions[action]({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(fields);
    expect(service).not.toHaveBeenCalled();
  });

  it.each([
    ["createProductAction", ["organizationId", "name", "price", "code"], products.createProduct],
    [
      "updateProductAction",
      ["organizationId", "productId", "name", "price", "code"],
      products.updateProduct,
    ],
    ["archiveProductAction", ["organizationId", "productId", "archived"], products.archiveProduct],
  ] as const)("%s", async (action, fields, service) => {
    const input = { organizationId: "1", productId: "1", name: " ", price: "1,5", code: "A B", archived: "x" };
    const state = await productActions[action]({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(fields);
    expect(state.values).toEqual(input);
    expect(service).not.toHaveBeenCalled();
  });

  it("savePermissionsAction", async () => {
    const state = await permissionActions.savePermissionsAction({}, form({ sellerId: "1" }));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "sellerId"]);
    expect(permissions.setSellerPermissions).not.toHaveBeenCalled();
  });

  it("createTokenAction", async () => {
    const input = { organizationId: "1", label: " x " };
    const state = await integrationActions.createTokenAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "label"]);
    expect(integrations.createWebhookToken).not.toHaveBeenCalled();
  });

  it("revokeTokenAction", async () => {
    const input = { organizationId: "1", tokenId: "1" };
    const state = await integrationActions.revokeTokenAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "tokenId"]);
    expect(integrations.revokeWebhookToken).not.toHaveBeenCalled();
  });

  it.each([
    ["setWorkWeekAction", { organizationId }, ["weekdays"], calendar.setWorkWeek],
    [
      "addDateAction",
      { organizationId: "1", day: "x", name: " ", kind: "x" },
      ["organizationId", "day", "name", "kind"],
      calendar.addDate,
    ],
    [
      "removeDateAction",
      { organizationId: "1", dateId: "1" },
      ["organizationId", "dateId"],
      calendar.removeDate,
    ],
  ] as const)("%s", async (action, input, fields, service) => {
    const state = await calendarActions[action]({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(fields);
    expect(state.values).toEqual(input);
    expect(service).not.toHaveBeenCalled();
  });
});

describe("landing pages", () => {
  it("a new organization opens on its landing page", async () => {
    vi.mocked(organizations.createOrganization).mockResolvedValue({ organizationId });
    const input = { name: "Aurora", displayName: "Ana", currency: "BRL", timeZone: "UTC" };
    await organizationActions.createOrganizationAction({}, form(input));
    expect(redirect).toHaveBeenCalledWith(`/org/${organizationId}`);
  });

  it("an accepted invitation opens the landing page of the organization", async () => {
    vi.mocked(invitations.acceptInvitation).mockResolvedValue({ organizationId });
    const input = { token: "a".repeat(43), displayName: "Ana" };
    await invitationActions.acceptInvitationAction({}, form(input));
    expect(redirect).toHaveBeenCalledWith(`/org/${organizationId}`);
  });
});

it("acceptInvitationAction keeps the name that the service refuses", async () => {
  vi.mocked(invitations.acceptInvitation).mockResolvedValue({
    error: refusal("Use at least one visible character.", "displayName"),
  });
  vi.mocked(getLanguage).mockResolvedValue("pt-BR");
  const input = { token: "a".repeat(43), displayName: "Ana" };
  expect(await invitationActions.acceptInvitationAction({}, form(input))).toEqual({
    errors: { displayName: ["Use pelo menos um caractere visível."] },
    values: input,
  });
  expect(redirect).not.toHaveBeenCalled();
});

describe("sales actions", () => {
  it("say which sale was recorded", async () => {
    vi.mocked(sales.recordSale).mockResolvedValue({ number: 1042 });
    const items = JSON.stringify([{ productId: id, price: "10" }]);
    const state = await salesActions.recordSaleAction({}, form({ organizationId, items }));
    expect(state).toEqual({ number: 1042 });
    expect(revalidatePath).toHaveBeenCalledWith("/org/[orgId]/sales", "layout");
  });

  it("keep the values when the service refuses", async () => {
    vi.mocked(sales.returnSale).mockResolvedValue({
      error: refusal("The return is higher than the amount left."),
    });
    const values = { organizationId, saleId: id, amount: "10" };
    const state = await salesActions.returnSaleAction({}, form(values));
    expect(state).toEqual({
      message: "The return is higher than the amount left.",
      values,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("show an error of the database on its line", async () => {
    const sentence = "This product was archived.";
    vi.mocked(sales.recordSale).mockResolvedValue({
      error: refusal(sentence, "items[0].productId"),
    });
    const items = JSON.stringify([{ productId: id, price: "10" }]);
    const state = await salesActions.recordSaleAction({}, form({ organizationId, items }));
    expect(state).toEqual({
      errors: { "items[0].productId": [sentence] },
      values: { organizationId, items },
    });
  });

  it("give the number of a sale that exists, for the page to open it", async () => {
    vi.mocked(sales.findSale).mockResolvedValue({});
    const state = await salesActions.findSaleAction({}, form({ organizationId, number: "#1042" }));
    expect(sales.findSale).toHaveBeenCalledWith({ organizationId, number: 1042 });
    expect(state).toEqual({ number: 1042 });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("say when there is no such sale", async () => {
    vi.mocked(sales.findSale).mockResolvedValue({
      error: refusal("This sale was not found.", "number"),
    });
    const state = await salesActions.findSaleAction({}, form({ organizationId, number: "1042" }));
    expect(state).toEqual({
      errors: { number: ["This sale was not found."] },
      values: { organizationId, number: "1042" },
    });
  });
});

describe("product actions", () => {
  const product = { organizationId, name: " Installation ", price: "420", code: "INSTALL" };
  const archived = { organizationId, productId: id, archived: "true" };
  const cases = [
    ["createProductAction", product, products.createProduct, "Installation created."],
    ["updateProductAction", { ...product, productId: id }, products.updateProduct, "Installation saved."],
    ["archiveProductAction", archived, products.archiveProduct, "Product archived."],
    [
      "archiveProductAction",
      { ...archived, archived: "false" },
      products.archiveProduct,
      "Product restored.",
    ],
  ] as const;

  it.each(cases)("%s says what it did", async (action, input, service, success) => {
    vi.mocked<(input: never) => Promise<object>>(service).mockResolvedValue({});
    expect(await productActions[action]({}, form(input))).toEqual({ success });
    expect(service).toHaveBeenCalledOnce();
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      [`/org/${organizationId}/settings/products`],
      [`/org/${organizationId}/sales`],
    ]);
  });

  it.each(cases)("%s keeps the values when the service refuses", async (action, input, service) => {
    const sentence = "Another product has this name.";
    vi.mocked<(input: never) => Promise<object>>(service).mockResolvedValue({
      error: refusal(sentence, "name"),
    });
    expect(await productActions[action]({}, form(input))).toEqual({
      errors: { name: [sentence] },
      values: input,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("token actions", () => {
  it("return the new token once, with its label", async () => {
    vi.mocked(integrations.createWebhookToken).mockResolvedValue("the-token");
    const input = { organizationId, label: " Store system " };
    const state = await integrationActions.createTokenAction({}, form(input));
    expect(integrations.createWebhookToken).toHaveBeenCalledWith({
      organizationId,
      label: "Store system",
    });
    expect(state).toEqual({ created: { label: "Store system", token: "the-token" } });
    expect(revalidatePath).toHaveBeenCalledWith(`/org/${organizationId}/settings/integrations`);
  });

  it("say when there is no such token", async () => {
    vi.mocked(integrations.revokeWebhookToken).mockResolvedValue({
      error: refusal("This token was not found."),
    });
    const input = { organizationId, tokenId: id };
    const state = await integrationActions.revokeTokenAction({}, form(input));
    expect(state.message).toBe("This token was not found.");
  });
});

describe("calendar actions", () => {
  const date = { day: "2026-12-25", name: "Christmas", kind: "day_off" };
  const cases = [
    ["setWorkWeekAction", { organizationId, day1: "on" }, calendar.setWorkWeek, "Working days saved."],
    ["addDateAction", { organizationId, ...date }, calendar.addDate, "Date added."],
    ["removeDateAction", { organizationId, dateId: id }, calendar.removeDate, undefined],
  ] as const;

  it.each(cases)("%s says what it did", async (action, input, service, success) => {
    vi.mocked<(input: never) => Promise<object>>(service).mockResolvedValue({});
    const state = await calendarActions[action]({}, form(input));
    expect(state).toEqual(success ? { success } : {});
    expect(service).toHaveBeenCalledOnce();
    expect(revalidatePath).toHaveBeenCalledWith(`/org/${organizationId}/settings/company/calendar`);
  });

  it.each(cases)("%s shows an error of the database on its field", async (action, input, service) => {
    const sentence = "This date is already in the list. Remove it first.";
    const error = refusal(sentence, "day");
    vi.mocked<(input: never) => Promise<object>>(service).mockResolvedValue({ error });
    const state = await calendarActions[action]({}, form(input));
    expect(state).toEqual({ errors: { day: [sentence] }, values: input });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("saveGoalsAction", () => {
  const line = { sellerId: id, before: "100.00", after: "200.00" };
  const input = (...lines: object[]) => ({
    organizationId,
    month: "2026-12",
    goals: JSON.stringify(lines),
  });
  const page = `/org/${organizationId}/settings/goals`;

  it("says that the goals were saved", async () => {
    vi.mocked(goals.saveGoals).mockResolvedValue({ status: "saved" });
    expect(await goalActions.saveGoalsAction({}, form(input(line)))).toEqual({
      success: "Goals saved.",
    });
    expect(goals.saveGoals).toHaveBeenCalledWith({
      organizationId,
      month: "2026-12",
      goals: [{ sellerId: id, before: 10000, after: 20000 }],
    });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[page]]);
  });

  it("keeps the values, and refreshes the page when someone changed it", async () => {
    vi.mocked(goals.saveGoals).mockResolvedValue({
      status: "failed",
      error: refusal("This person is not a seller in this organization."),
      isOutdated: true,
    });
    const values = input(line);
    expect(await goalActions.saveGoalsAction({}, form(values))).toEqual({
      message: "This person is not a seller in this organization.",
      values,
    });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[page]]);
  });

  it.each([
    [
      "en",
      "The seller goals are R$2,000.00 below the company goal. Someone may have changed other goals of this month: Cancel shows the current ones.",
    ],
    [
      "pt-BR",
      "As metas dos vendedores estão R$\u00a02.000,00 abaixo da meta da empresa. Alguém pode ter mudado outras metas deste mês: Cancelar mostra as atuais.",
    ],
  ] as const)("never says that goals below the company goal were saved, in %s", async (language, message) => {
    vi.mocked(getLanguage).mockResolvedValue(language);
    vi.mocked(goals.saveGoals).mockResolvedValue({
      status: "below",
      missing: 2000,
      currency: "BRL",
    });
    const values = input(line);
    expect(await goalActions.saveGoalsAction({}, form(values))).toEqual({ message, values });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[page]]);
  });

  it("does not refresh the page of a month that closed", async () => {
    vi.mocked(goals.saveGoals).mockResolvedValue({
      status: "failed",
      error: refusal("This month is closed, so its goals cannot change."),
      isOutdated: false,
    });
    expect(await goalActions.saveGoalsAction({}, form(input(line)))).toMatchObject({
      message: "This month is closed, so its goals cannot change.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("says what is wrong with a line as the message of the form", async () => {
    const values = input(line, { ...line, sellerId: null, after: "1,000" });
    const state = await goalActions.saveGoalsAction({}, form(values));
    expect(state).toMatchObject({
      message: "Enter an amount like 50000.00, without commas.",
      values,
    });
    expect(goals.saveGoals).not.toHaveBeenCalled();
  });
});

describe("setCompanyDetailsAction", () => {
  const input = {
    organizationId,
    name: " Aurora Home ",
    legalName: "",
    taxId: "",
    email: "",
    phone: "",
    website: "",
  };

  it("refreshes the whole layout, because the menu has the name", async () => {
    vi.mocked(organizations.setCompanyDetails).mockResolvedValue({});
    expect(await organizationActions.setCompanyDetailsAction({}, form(input))).toEqual({
      success: "Company details saved.",
    });
    expect(organizations.setCompanyDetails).toHaveBeenCalledWith({
      organizationId,
      name: "Aurora Home",
      legalName: null,
      taxId: null,
      email: null,
      phone: null,
      website: null,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/org/[orgId]", "layout");
  });

  it("keeps the values when the database refuses", async () => {
    vi.mocked(organizations.setCompanyDetails).mockResolvedValue({
      error: refusal("Check the details and try again."),
    });
    expect(await organizationActions.setCompanyDetailsAction({}, form(input))).toEqual({
      message: "Check the details and try again.",
      values: input,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("savePermissionsAction", () => {
  it("saves the marked permissions and stays on the page", async () => {
    vi.mocked(permissions.setSellerPermissions).mockResolvedValue({});
    const input = { organizationId, sellerId: id, view_ranking: "on" };
    const state = await permissionActions.savePermissionsAction({}, form(input));
    expect(state).toEqual({ success: "Permissions saved." });
    expect(permissions.setSellerPermissions).toHaveBeenCalledWith({
      organizationId,
      sellerId: id,
      permissions: ["view_ranking"],
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/org/${organizationId}/settings/members`);
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("the language", () => {
  const signIn = { email: "ana@example.com", password: "secret" };
  const saveProfile = { organizationId, name: "Ana", shownName: "Ana", language: "pt-BR" };

  it("changes in every page after signing in, signing out and saving the profile", async () => {
    vi.mocked(auth.signIn).mockResolvedValue({});
    await authActions.signInAction({}, form(signIn));
    await authActions.signOutAction(form({}));
    vi.mocked(profile.saveProfile).mockResolvedValue({ savedName: "Ana" });
    await profileActions.saveProfileAction({}, form(saveProfile));
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ["/", "layout"],
      ["/", "layout"],
      ["/", "layout"],
    ]);
  });

  it("is the one of the page in the account that signs up", async () => {
    vi.mocked(getLanguage).mockResolvedValue("pt-BR");
    vi.mocked(auth.signUp).mockResolvedValue({});
    const input = { email: "ana@example.com", password: "long-enough" };
    expect(await authActions.signUpAction({}, form(input))).toEqual({ sentTo: input.email });
    expect(auth.signUp).toHaveBeenCalledWith({ ...input, next: "/" }, "pt-BR");
  });

  it("of the success of the profile is the one that was saved", async () => {
    vi.mocked(profile.saveProfile).mockResolvedValue({ savedName: "Ana" });
    expect(await profileActions.saveProfileAction({}, form(saveProfile))).toEqual({
      success: "Perfil salvo.",
      savedName: "Ana",
    });
  });

  it("of an error of the profile is the one of before, with the name that was saved", async () => {
    const sentence = "The language could not be changed here. Try again.";
    vi.mocked(profile.saveProfile).mockResolvedValue({
      error: refusal(sentence),
      savedName: "Ana",
    });
    expect(await profileActions.saveProfileAction({}, form(saveProfile))).toEqual({
      message: sentence,
      savedName: "Ana",
      values: saveProfile,
    });
    // The name may have been saved, and the menu shows it.
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });
});

describe("actions in Portuguese", () => {
  beforeEach(() => {
    vi.mocked(getLanguage).mockResolvedValue("pt-BR");
  });

  const date = { organizationId, day: "2026-12-25", name: "Natal", kind: "day_off" };
  const product = { organizationId, name: "Entrega", price: "45", code: "" };
  const company = {
    organizationId,
    name: "Aurora",
    legalName: "",
    taxId: "",
    email: "",
    phone: "",
    website: "",
  };
  const newGoals = { organizationId, month: "2026-12", goals: "[]" };

  it.each<[string, () => Promise<object>, object]>([
    [
      "auth",
      () => authActions.signInAction({}, form({ email: "x", password: "" })),
      { email: ["Digite um email válido."], password: ["Digite sua senha."] },
    ],
    [
      "organizations",
      () => organizationActions.setTimeZoneAction({}, form({ organizationId, timeZone: "" })),
      { timeZone: ["Escolha um fuso horário da lista."] },
    ],
    [
      "invitations",
      () =>
        invitationActions.createInvitationAction(
          {},
          form({ organizationId, email: "ana@example.com", role: "owner" }),
        ),
      { role: ["Escolha uma função."] },
    ],
    [
      "products",
      () => productActions.createProductAction({}, form({ ...product, price: "1,5" })),
      { price: ["Digite um valor como 50000.00, com ponto nos centavos e sem vírgula."] },
    ],
    [
      "sales",
      () => salesActions.findSaleAction({}, form({ organizationId, number: "x" })),
      { number: ["Digite o número da venda, como 1042."] },
    ],
    [
      "goals",
      () => goalActions.saveGoalsAction({}, form({ ...newGoals, month: "2026-13" })),
      { month: ["Escolha um mês válido."] },
    ],
    [
      "integrations",
      () => integrationActions.createTokenAction({}, form({ organizationId, label: "" })),
      { label: ["Use pelo menos 2 caracteres."] },
    ],
    [
      "profile",
      () =>
        profileActions.saveProfileAction(
          {},
          form({ organizationId, name: "x", shownName: "", language: "fr" }),
        ),
      { name: ["Use pelo menos 2 caracteres."], language: ["Escolha um idioma."] },
    ],
    [
      "calendar, the week",
      () => calendarActions.setWorkWeekAction({}, form({ organizationId })),
      { weekdays: ["Escolha pelo menos um dia."] },
    ],
    [
      "calendar, a date",
      () => calendarActions.addDateAction({}, form({ ...date, kind: "x" })),
      { kind: ["Escolha um tipo."] },
    ],
    [
      "calendar, a removal",
      () => calendarActions.removeDateAction({}, form({ organizationId, dateId: "1" })),
      { dateId: ["Confira este valor."] },
    ],
    [
      "permissions",
      () => permissionActions.savePermissionsAction({}, form({ organizationId, sellerId: "1" })),
      { sellerId: ["Confira este valor."] },
    ],
  ])("%s refuses", async (_, act, errors) => {
    expect(await act()).toMatchObject({ errors });
  });

  it("the database refuses", async () => {
    vi.mocked(auth.signIn).mockResolvedValue({ error: refusal("Wrong email or password.") });
    const signIn = form({ email: "ana@example.com", password: "x" });
    expect(await authActions.signInAction({}, signIn)).toMatchObject({
      message: "Email ou senha incorretos.",
    });
    vi.mocked(sales.findSale).mockResolvedValue({
      error: refusal("This sale was not found.", "number"),
    });
    const search = form({ organizationId, number: "1" });
    expect(await salesActions.findSaleAction({}, search)).toMatchObject({
      errors: { number: ["Esta venda não foi encontrada."] },
    });
    for (const [action, service, input] of [
      ["setWorkWeekAction", calendar.setWorkWeek, { organizationId, day1: "on" }],
      ["addDateAction", calendar.addDate, date],
      ["removeDateAction", calendar.removeDate, { organizationId, dateId: id }],
    ] as const) {
      vi.mocked<(input: never) => Promise<object>>(service).mockResolvedValue({
        error: refusal("This date is over. Choose today or a later one.", "day"),
      });
      expect(await calendarActions[action]({}, form(input))).toMatchObject({
        errors: { day: ["Esta data já passou. Escolha hoje ou uma data futura."] },
      });
    }
  });

  it.each<[string, () => unknown, () => Promise<object>, string]>([
    [
      "organizations",
      () => vi.mocked(organizations.setCompanyDetails).mockResolvedValue({}),
      () => organizationActions.setCompanyDetailsAction({}, form(company)),
      "Dados da empresa salvos.",
    ],
    [
      "products",
      () => vi.mocked(products.createProduct).mockResolvedValue({}),
      () => productActions.createProductAction({}, form(product)),
      "O produto Entrega foi criado.",
    ],
    [
      "goals",
      () => vi.mocked(goals.saveGoals).mockResolvedValue({ status: "saved" }),
      () => goalActions.saveGoalsAction({}, form(newGoals)),
      "Metas salvas.",
    ],
    [
      "permissions",
      () => vi.mocked(permissions.setSellerPermissions).mockResolvedValue({}),
      () => permissionActions.savePermissionsAction({}, form({ organizationId, sellerId: id })),
      "Permissões salvas.",
    ],
    [
      "calendar, the week",
      () => vi.mocked(calendar.setWorkWeek).mockResolvedValue({}),
      () => calendarActions.setWorkWeekAction({}, form({ organizationId, day1: "on" })),
      "Dias úteis salvos.",
    ],
    [
      "calendar, a date",
      () => vi.mocked(calendar.addDate).mockResolvedValue({}),
      () => calendarActions.addDateAction({}, form(date)),
      "Data adicionada.",
    ],
  ])("%s says what it did", async (_, answer, act, success) => {
    answer();
    expect(await act()).toEqual({ success });
  });
});
