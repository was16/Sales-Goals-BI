import { defineTexts } from "@/lib/texts";
import type { Action, Subject } from "@/server/audit/schema";

/** A sale, or a return of one. The values arrive already formatted. */
type Sale = { number: string; seller: string; amount: string };
/** With the day of what was canceled. */
type Canceled = Sale & { day: string };
/** `items` are the names of the products. Undefined in entries from before the app had them. */
type Recorded = Sale & { items: string | undefined };
/** `seller` is null for the company. */
type Goal = { seller: string | null; month: string };
type CalendarDate = { name: string; day: string; isDayOff: boolean; repeats: boolean };

export const auditTexts = defineTexts({
  en: {
    title: "Audit",
    description:
      "What people, the webhook and the TV link did. Invitations, new members and signing in are not recorded.",
    subject: "Subject",
    allSubjects: "All subjects",
    subjects: {
      sales: "Sales",
      products: "Products",
      goals: "Goals",
      permissions: "Permissions",
      members: "Members",
      settings: "Settings",
      integrations: "Integrations",
      tv: "TV",
    } satisfies Record<Subject, string>,
    doneBy: "Done by",
    everyone: "Everyone",
    search: "Search",
    nothing: "Nothing was recorded with these filters.",
    today: "Today",
    yesterday: "Yesterday",
    changedTo: "to",
    pages: "Pages of the audit",
    newest: "Newest",
    older: "Older",

    // Who did it
    webhook: "Webhook",
    webhookToken: (label: string) => `Webhook (${label})`,
    tvLink: "TV link",
    outsider: "Someone outside the organization",
    unknownPerson: "Unknown person",

    /** What was done. The author is beside each sentence, and not in it. */
    sentences: {
      "sale.recorded": ({
        number,
        seller,
        amount,
        items,
        externalId,
      }: Recorded & { externalId: string | undefined }) =>
        `Recorded sale #${number} of ${seller}: ${amount}.` +
        (items === undefined ? "" : ` Products: ${items}.`) +
        (externalId === undefined ? "" : ` Number in the other system: ${externalId}.`),
      "sale.canceled": ({ number, seller, day, amount }: Canceled) =>
        `Canceled sale #${number} of ${seller}, from ${day}: ${amount}.`,
      "return.recorded": ({
        number,
        seller,
        amount,
        items,
        fee,
      }: Recorded & { fee: string | undefined }) =>
        `Recorded a return of sale #${number} of ${seller}: ${amount}.` +
        (items === undefined ? "" : ` Products: ${items}.`) +
        (fee === undefined ? "" : ` Fee: ${fee}.`),
      "return.canceled": ({ number, seller, day, amount }: Canceled) =>
        `Canceled a return of sale #${number} of ${seller}, from ${day}: ${amount}.`,
      "product.created": ({ name, code, price }: { name: string; code: string; price: string }) =>
        `Created the product ${name}, code ${code}: ${price}.`,
      "product.updated": ({ name }: { name: string }) => `Changed the product ${name}.`,
      "product.archived": ({ name }: { name: string }) => `Archived the product ${name}.`,
      "product.restored": ({ name }: { name: string }) => `Restored the product ${name}.`,
      "goal.created": ({ seller, month }: Goal) =>
        seller === null
          ? `Set the goal of the company for ${month}.`
          : `Set the goal of ${seller} for ${month}.`,
      "goal.updated": ({ seller, month }: Goal) =>
        seller === null
          ? `Changed the goal of the company for ${month}.`
          : `Changed the goal of ${seller} for ${month}.`,
      "goal.removed": ({ seller, month }: Goal) =>
        seller === null
          ? `Removed the goal of the company for ${month}.`
          : `Removed the goal of ${seller} for ${month}.`,
      "permissions.changed": ({ seller }: { seller: string }) =>
        `Changed the permissions of ${seller}.`,
      "member.name_changed": () => "Changed their own name.",
      "organization.details_changed": () => "Changed the company details.",
      "organization.currency_changed": () => "Changed the currency.",
      "organization.time_zone_changed": () => "Changed the time zone.",
      "organization.work_week_changed": () => "Changed the working days of the week.",
      "calendar_date.added": ({ name, day, isDayOff, repeats }: CalendarDate) =>
        `Added ${name} to the calendar, on ${day}${repeats ? ", every year" : ""}: ${isDayOff ? "day off" : "working day"}.`,
      "calendar_date.removed": ({ name, day, isDayOff, repeats }: CalendarDate) =>
        `Removed ${name} from the calendar, on ${day}${repeats ? ", every year" : ""}: ${isDayOff ? "day off" : "working day"}.`,
      "token.created": ({ label }: { label: string }) => `Created the webhook token ${label}.`,
      "token.revoked": ({ label }: { label: string }) => `Revoked the webhook token ${label}.`,
      "tv.settings_changed": () => "Changed what the TV link shows.",
      "tv.link_created": ({ replaced }: { replaced: boolean }) =>
        replaced
          ? "Created a new TV link, which replaced the previous one."
          : "Created a TV link.",
      "tv.link_ended": () => "Turned off the TV link.",
      "tv.amounts_refused": () =>
        "Tried to see the hidden amounts with the TV link. It was blocked.",
    } satisfies Record<Action, unknown>,

    /** What changed, before the two values. */
    changes: {
      goal: "Goal",
      name: "Name",
      code: "Code",
      price: "Price",
      permissions: "Permissions",
      currency: "Currency",
      timeZone: "Time zone",
      workingDays: "Working days",
      ranking: "Ranking",
      company: "Company",
      amounts: "Amounts",
      order: "Order",
    },
    on: "On",
    off: "Off",
    noGoal: "None",
    noPermissions: "None",
    noDays: "None",
    noDetail: "None",
    endedPermissions: { view_goals: "Goals", view_members: "Members" },
  },
  "pt-BR": {
    title: "Auditoria",
    description:
      "O que as pessoas, o webhook e o link da TV fizeram. Convites, novos membros e entradas no app não são registrados.",
    subject: "Assunto",
    allSubjects: "Todos os assuntos",
    subjects: {
      sales: "Vendas",
      products: "Produtos",
      goals: "Metas",
      permissions: "Permissões",
      members: "Membros",
      settings: "Configurações",
      integrations: "Integrações",
      tv: "TV",
    },
    doneBy: "Feito por",
    everyone: "Todos",
    search: "Buscar",
    nothing: "Nada foi registrado com estes filtros.",
    today: "Hoje",
    yesterday: "Ontem",
    changedTo: "para",
    pages: "Páginas da auditoria",
    newest: "Mais recentes",
    older: "Mais antigos",

    webhook: "Webhook",
    webhookToken: (label) => `Webhook (${label})`,
    tvLink: "Link da TV",
    outsider: "Alguém de fora da empresa",
    unknownPerson: "Pessoa desconhecida",

    sentences: {
      "sale.recorded": ({ number, seller, amount, items, externalId }) =>
        `Registrou a venda #${number} de ${seller}: ${amount}.` +
        (items === undefined ? "" : ` Produtos: ${items}.`) +
        (externalId === undefined ? "" : ` Número no outro sistema: ${externalId}.`),
      "sale.canceled": ({ number, seller, day, amount }) =>
        `Cancelou a venda #${number} de ${seller}, do dia ${day}: ${amount}.`,
      "return.recorded": ({ number, seller, amount, items, fee }) =>
        `Registrou uma devolução da venda #${number} de ${seller}: ${amount}.` +
        (items === undefined ? "" : ` Produtos: ${items}.`) +
        (fee === undefined ? "" : ` Taxa: ${fee}.`),
      "return.canceled": ({ number, seller, day, amount }) =>
        `Cancelou uma devolução da venda #${number} de ${seller}, do dia ${day}: ${amount}.`,
      "product.created": ({ name, code, price }) =>
        `Criou o produto ${name}, código ${code}: ${price}.`,
      "product.updated": ({ name }) => `Mudou o produto ${name}.`,
      "product.archived": ({ name }) => `Arquivou o produto ${name}.`,
      "product.restored": ({ name }) => `Restaurou o produto ${name}.`,
      "goal.created": ({ seller, month }) =>
        seller === null
          ? `Definiu a meta da empresa para ${month}.`
          : `Definiu a meta de ${seller} para ${month}.`,
      "goal.updated": ({ seller, month }) =>
        seller === null
          ? `Mudou a meta da empresa para ${month}.`
          : `Mudou a meta de ${seller} para ${month}.`,
      "goal.removed": ({ seller, month }) =>
        seller === null
          ? `Removeu a meta da empresa para ${month}.`
          : `Removeu a meta de ${seller} para ${month}.`,
      "permissions.changed": ({ seller }) => `Mudou as permissões de ${seller}.`,
      "member.name_changed": () => "Mudou o próprio nome.",
      "organization.details_changed": () => "Mudou os dados da empresa.",
      "organization.currency_changed": () => "Mudou a moeda.",
      "organization.time_zone_changed": () => "Mudou o fuso horário.",
      "organization.work_week_changed": () => "Mudou os dias úteis da semana.",
      "calendar_date.added": ({ name, day, isDayOff, repeats }) =>
        `Adicionou ${name} ao calendário, em ${day}${repeats ? ", todos os anos" : ""}: ${isDayOff ? "folga" : "dia de trabalho"}.`,
      "calendar_date.removed": ({ name, day, isDayOff, repeats }) =>
        `Removeu ${name} do calendário, em ${day}${repeats ? ", todos os anos" : ""}: ${isDayOff ? "folga" : "dia de trabalho"}.`,
      "token.created": ({ label }) => `Criou o token do webhook ${label}.`,
      "token.revoked": ({ label }) => `Revogou o token do webhook ${label}.`,
      "tv.settings_changed": () => "Mudou o que o link da TV mostra.",
      "tv.link_created": ({ replaced }) =>
        replaced
          ? "Criou um novo link da TV, que substituiu o anterior."
          : "Criou um link da TV.",
      "tv.link_ended": () => "Desligou o link da TV.",
      "tv.amounts_refused": () =>
        "Tentou ver os valores ocultos com o link da TV. A tentativa foi bloqueada.",
    },

    changes: {
      goal: "Meta",
      name: "Nome",
      code: "Código",
      price: "Preço",
      permissions: "Permissões",
      currency: "Moeda",
      timeZone: "Fuso horário",
      workingDays: "Dias úteis",
      ranking: "Ranking",
      company: "Empresa",
      amounts: "Valores",
      order: "Ordem",
    },
    on: "Ligado",
    off: "Desligado",
    noGoal: "Sem meta",
    noPermissions: "Nenhuma",
    noDays: "Nenhum",
    noDetail: "Vazio",
    endedPermissions: { view_goals: "Metas", view_members: "Membros" },
  },
});
