import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/service");
vi.mock("@/server/organizations/service");
vi.mock("@/server/invitations/service");
vi.mock("@/server/goals/service");
vi.mock("@/server/products/service");
vi.mock("@/server/sales/service");
vi.mock("@/server/permissions/service");
vi.mock("@/server/integrations/service");
vi.mock("@/server/calendar/service");

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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
import * as organizationActions from "@/server/organizations/actions";
import * as organizations from "@/server/organizations/service";
import * as permissionActions from "@/server/permissions/actions";
import * as permissions from "@/server/permissions/service";
import * as productActions from "@/server/products/actions";
import * as products from "@/server/products/service";
import * as salesActions from "@/server/sales/actions";
import * as sales from "@/server/sales/service";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

beforeEach(() => vi.clearAllMocks());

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
    ["findSaleAction", ["organizationId", "number"], sales.getSale],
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

describe("sales actions", () => {
  it("say which sale was recorded", async () => {
    vi.mocked(sales.recordSale).mockResolvedValue({ number: 1042 });
    const items = JSON.stringify([{ productId: id, price: "10" }]);
    const state = await salesActions.recordSaleAction({}, form({ organizationId, items }));
    expect(state).toEqual({ number: 1042 });
    expect(revalidatePath).toHaveBeenCalledWith("/org/[orgId]/sales", "layout");
  });

  it("keep the values when the service refuses", async () => {
    vi.mocked(sales.returnSale).mockResolvedValue({ error: { message: "Too much." } });
    const values = { organizationId, saleId: id, amount: "10" };
    const state = await salesActions.returnSaleAction({}, form(values));
    expect(state).toEqual({ message: "Too much.", values });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("show an error of the database on its line", async () => {
    const errors = { "items[0].productId": ["This product was archived."] };
    vi.mocked(sales.recordSale).mockResolvedValue({ error: { errors } });
    const items = JSON.stringify([{ productId: id, price: "10" }]);
    const state = await salesActions.recordSaleAction({}, form({ organizationId, items }));
    expect(state).toEqual({ errors, values: { organizationId, items } });
  });

  it("give the number of a sale that exists, for the page to open it", async () => {
    vi.mocked(sales.getSale).mockResolvedValue({} as Awaited<ReturnType<typeof sales.getSale>>);
    const state = await salesActions.findSaleAction({}, form({ organizationId, number: "#1042" }));
    expect(sales.getSale).toHaveBeenCalledWith(organizationId, 1042);
    expect(state).toEqual({ number: 1042 });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("say when there is no such sale", async () => {
    vi.mocked(sales.getSale).mockResolvedValue(null);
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
    vi.mocked<(input: never) => Promise<object | null>>(service).mockResolvedValue(null);
    expect(await productActions[action]({}, form(input))).toEqual({ success });
    expect(service).toHaveBeenCalledOnce();
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      [`/org/${organizationId}/settings/products`],
      [`/org/${organizationId}/sales`],
    ]);
  });

  it.each(cases)("%s keeps the values when the service refuses", async (action, input, service) => {
    const errors = { name: ["Taken."] };
    vi.mocked<(input: never) => Promise<object | null>>(service).mockResolvedValue({ errors });
    expect(await productActions[action]({}, form(input))).toEqual({ errors, values: input });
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
    vi.mocked(integrations.revokeWebhookToken).mockResolvedValue({ error: "Not found." });
    const input = { organizationId, tokenId: id };
    const state = await integrationActions.revokeTokenAction({}, form(input));
    expect(state.message).toBe("Not found.");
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
    const error = { field: "day", message: "Taken." };
    vi.mocked<(input: never) => Promise<object>>(service).mockResolvedValue({ error });
    const state = await calendarActions[action]({}, form(input));
    expect(state).toEqual({ errors: { day: ["Taken."] }, values: input });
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
    vi.mocked(goals.saveGoals).mockResolvedValue({});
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
    vi.mocked(goals.saveGoals).mockResolvedValue({ error: "Below.", isOutdated: true });
    const values = input(line);
    expect(await goalActions.saveGoalsAction({}, form(values))).toEqual({
      message: "Below.",
      values,
    });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[page]]);
  });

  it("does not refresh the page of a month that closed", async () => {
    vi.mocked(goals.saveGoals).mockResolvedValue({ error: "Closed." });
    expect(await goalActions.saveGoalsAction({}, form(input(line)))).toMatchObject({
      message: "Closed.",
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
    vi.mocked(organizations.setCompanyDetails).mockResolvedValue({ error: "Check." });
    expect(await organizationActions.setCompanyDetailsAction({}, form(input))).toEqual({
      message: "Check.",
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
