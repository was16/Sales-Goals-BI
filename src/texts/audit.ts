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
      attempts: "Blocked attempts",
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
    } satisfies Record<Exclude<Action, "access.refused">, unknown>,

    /** What was refused, by its technical name. */
    refused: {
      calls: {
        add_calendar_date: "Tried to add a date to the calendar. It was blocked.",
        audit_entries: "Tried to see the audit. It was blocked.",
        cancel_return: "Tried to cancel a return. It was blocked.",
        cancel_sale: "Tried to cancel a sale. It was blocked.",
        create_invitation: "Tried to invite someone. It was blocked.",
        create_product: "Tried to create a product. It was blocked.",
        create_tv_link: "Tried to create a TV link. It was blocked.",
        create_webhook_token: "Tried to create a webhook token. It was blocked.",
        dashboard: "Tried to see the dashboard. It was blocked.",
        dismiss_attempts: "Tried to dismiss a notice of blocked attempts. It was blocked.",
        end_tv_link: "Tried to turn off the TV link. It was blocked.",
        get_company_details: "Tried to see the company details. It was blocked.",
        get_time_zone: "Tried to see the time zone. It was blocked.",
        record_sale: "Tried to record a sale. It was blocked.",
        remove_calendar_date: "Tried to remove a date from the calendar. It was blocked.",
        return_sale: "Tried to record a return. It was blocked.",
        revoke_invitation: "Tried to revoke an invitation. It was blocked.",
        revoke_webhook_token: "Tried to revoke a webhook token. It was blocked.",
        set_company_details: "Tried to change the company details. It was blocked.",
        set_currency: "Tried to change the currency. It was blocked.",
        set_goals: "Tried to change goals. It was blocked.",
        set_product_archived: "Tried to archive or restore a product. It was blocked.",
        set_seller_permissions: "Tried to change the permissions of a seller. It was blocked.",
        set_time_zone: "Tried to change the time zone. It was blocked.",
        set_tv_settings: "Tried to change what the TV link shows. It was blocked.",
        set_work_week: "Tried to change the working days of the week. It was blocked.",
        tv: "Tried to see TV mode. It was blocked.",
        update_product: "Tried to change a product. It was blocked.",
      },
      call: (name: string) => `Tried to use ${name}. It was blocked.`,
      writes: {
        insert: (table: string) =>
          `Tried to add ${table} directly in the database. It was blocked.`,
        update: (table: string) =>
          `Tried to change ${table} directly in the database. It was blocked.`,
        delete: (table: string) =>
          `Tried to remove ${table} directly in the database. It was blocked.`,
      },
      /** The ones of the database, in the sentences above. */
      tables: {
        attempt_dismissals: "dismissed notices",
        audit_log: "entries of the audit",
        calendar_dates: "dates of the calendar",
        goal_versions: "versions of goals",
        goals: "goals",
        invitations: "invitations",
        memberships: "members",
        organizations: "organizations",
        products: "products",
        sale_items: "products of a sale",
        sale_return_items: "products of a return",
        sale_returns: "returns",
        sales: "sales",
        seller_codes: "codes of sellers",
        seller_permissions: "permissions of sellers",
        tv_settings: "settings of TV mode",
        webhook_tokens: "webhook tokens",
        work_weeks: "working days of the week",
      },
    },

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
      attempts: "Tentativas bloqueadas",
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

    refused: {
      calls: {
        add_calendar_date: "Tentou adicionar uma data ao calendário. A tentativa foi bloqueada.",
        audit_entries: "Tentou ver a auditoria. A tentativa foi bloqueada.",
        cancel_return: "Tentou cancelar uma devolução. A tentativa foi bloqueada.",
        cancel_sale: "Tentou cancelar uma venda. A tentativa foi bloqueada.",
        create_invitation: "Tentou convidar alguém. A tentativa foi bloqueada.",
        create_product: "Tentou criar um produto. A tentativa foi bloqueada.",
        create_tv_link: "Tentou criar um link da TV. A tentativa foi bloqueada.",
        create_webhook_token: "Tentou criar um token do webhook. A tentativa foi bloqueada.",
        dashboard: "Tentou ver o dashboard. A tentativa foi bloqueada.",
        dismiss_attempts:
          "Tentou dispensar um aviso de tentativas bloqueadas. A tentativa foi bloqueada.",
        end_tv_link: "Tentou desligar o link da TV. A tentativa foi bloqueada.",
        get_company_details: "Tentou ver os dados da empresa. A tentativa foi bloqueada.",
        get_time_zone: "Tentou ver o fuso horário. A tentativa foi bloqueada.",
        record_sale: "Tentou registrar uma venda. A tentativa foi bloqueada.",
        remove_calendar_date: "Tentou remover uma data do calendário. A tentativa foi bloqueada.",
        return_sale: "Tentou registrar uma devolução. A tentativa foi bloqueada.",
        revoke_invitation: "Tentou revogar um convite. A tentativa foi bloqueada.",
        revoke_webhook_token: "Tentou revogar um token do webhook. A tentativa foi bloqueada.",
        set_company_details: "Tentou alterar os dados da empresa. A tentativa foi bloqueada.",
        set_currency: "Tentou alterar a moeda. A tentativa foi bloqueada.",
        set_goals: "Tentou alterar metas. A tentativa foi bloqueada.",
        set_product_archived: "Tentou arquivar ou restaurar um produto. A tentativa foi bloqueada.",
        set_seller_permissions:
          "Tentou alterar as permissões de um vendedor. A tentativa foi bloqueada.",
        set_time_zone: "Tentou alterar o fuso horário. A tentativa foi bloqueada.",
        set_tv_settings: "Tentou alterar o que o link da TV mostra. A tentativa foi bloqueada.",
        set_work_week: "Tentou alterar os dias úteis da semana. A tentativa foi bloqueada.",
        tv: "Tentou ver o modo TV. A tentativa foi bloqueada.",
        update_product: "Tentou alterar um produto. A tentativa foi bloqueada.",
      },
      call: (name) => `Tentou usar ${name}. A tentativa foi bloqueada.`,
      writes: {
        insert: (table) =>
          `Tentou adicionar ${table} direto no banco de dados. A tentativa foi bloqueada.`,
        update: (table) =>
          `Tentou alterar ${table} direto no banco de dados. A tentativa foi bloqueada.`,
        delete: (table) =>
          `Tentou remover ${table} direto no banco de dados. A tentativa foi bloqueada.`,
      },
      tables: {
        attempt_dismissals: "avisos dispensados",
        audit_log: "registros da auditoria",
        calendar_dates: "datas do calendário",
        goal_versions: "versões de metas",
        goals: "metas",
        invitations: "convites",
        memberships: "membros",
        organizations: "empresas",
        products: "produtos",
        sale_items: "produtos de uma venda",
        sale_return_items: "produtos de uma devolução",
        sale_returns: "devoluções",
        sales: "vendas",
        seller_codes: "códigos de vendedores",
        seller_permissions: "permissões de vendedores",
        tv_settings: "configurações do modo TV",
        webhook_tokens: "tokens do webhook",
        work_weeks: "dias úteis da semana",
      },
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
