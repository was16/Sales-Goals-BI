import { defineTexts } from "@/lib/texts";

/** The tabs, the details of the company and its region. */
export const settingsTexts = defineTexts({
  en: {
    title: "Settings",
    tabs: {
      company: "Company",
      goals: "Goals",
      products: "Products",
      members: "Members",
      integrations: "Integrations",
    },
    company: "Company",
    parts: { details: "Company details", region: "Region", calendar: "Working calendar" },

    detailsDescription:
      "The name appears in the menu, in invitations and on the TV. Only owners and managers see the other details.",
    details: {
      name: "Company name",
      legalName: "Legal name",
      taxId: "Tax ID",
      email: "Contact email",
      phone: "Phone",
      website: "Website",
    },
    saveDetails: "Save details",
    detailsSaved: "Company details saved.",

    regionDescription:
      "Goals and sales use this currency. The time zone decides when each month starts and ends.",
    currency: "Currency",
    currencyLocked: "The currency cannot change once there are goals or sales.",
    pricesStay: "The prices of the products keep their numbers.",
    saveCurrency: "Save the currency",
    timeZone: "Time zone",
    saveTimeZone: "Save the time zone",
  },
  "pt-BR": {
    title: "Configurações",
    tabs: {
      company: "Empresa",
      goals: "Metas",
      products: "Produtos",
      members: "Membros",
      integrations: "Integrações",
    },
    company: "Empresa",
    parts: { details: "Dados da empresa", region: "Região", calendar: "Calendário de trabalho" },

    detailsDescription:
      "O nome aparece no menu, nos convites e na TV. Só donos e gerentes veem os outros dados.",
    details: {
      name: "Nome da empresa",
      legalName: "Razão social",
      taxId: "CNPJ",
      email: "Email de contato",
      phone: "Telefone",
      website: "Site",
    },
    saveDetails: "Salvar dados",
    detailsSaved: "Dados da empresa salvos.",

    regionDescription:
      "As metas e as vendas usam esta moeda. O fuso horário decide quando cada mês começa e termina.",
    currency: "Moeda",
    currencyLocked: "A moeda não pode mudar depois que há metas ou vendas.",
    pricesStay: "Os preços dos produtos mantêm os mesmos números.",
    saveCurrency: "Salvar a moeda",
    timeZone: "Fuso horário",
    saveTimeZone: "Salvar o fuso horário",
  },
});
