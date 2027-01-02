import { defineTexts, plural } from "@/lib/texts";

/** Used in more than one area of the app. */
export const commonTexts = defineTexts({
  en: {
    appDescription: "Monthly sales goals and a live leaderboard for retail teams.",
    notFoundTitle: "Page not found",
    notFoundDescription: "It does not exist, or you do not have access to it.",
    goHome: "Go to the home page",
    errorTitle: "Something went wrong",
    errorDescription: "Please try again in a moment.",
    tryAgain: "Try again",

    close: "Close",
    save: "Save",
    cancel: "Cancel",
    copy: "Copy",
    copied: "Copied",
    /** `what` is a name such as "the address". */
    copyWhat: (what: string) => `Copy ${what}`,
    copiedWhat: (what: string) => `Copied ${what}`,
    copyNow: "Copy it now: it will not be shown again.",

    signOut: "Sign out",
    theme: "Theme",
    themes: { light: "Light theme", dark: "Dark theme", system: "System theme" },

    months: "Months",
    previousMonth: "Previous month",
    currentMonth: "Current month",
    nextMonth: "Next month",

    noSellers: "No sellers have joined yet.",
    actions: "Actions",
    sales: (count: number, text: string) => plural(count, `${text} sale`, `${text} sales`),
    noGoal: "No goal",
    goalReached: "Goal reached",
    /** On a podium, so from 1 to 3. */
    place: (position: number) => ["1st", "2nd", "3rd"][position - 1],
    order: "Order",
    /** The orders of a ranking, by the name that each one has in the address. */
    orders: { goal: "% of goal", net: "Net amount", sales: "Number of sales" },
  },
  "pt-BR": {
    appDescription: "Metas mensais de vendas e um ranking ao vivo para equipes do varejo.",
    notFoundTitle: "Página não encontrada",
    notFoundDescription: "Ela não existe ou você não tem acesso a ela.",
    goHome: "Ir para a página inicial",
    errorTitle: "Algo deu errado",
    errorDescription: "Tente novamente em instantes.",
    tryAgain: "Tentar novamente",

    close: "Fechar",
    save: "Salvar",
    cancel: "Cancelar",
    copy: "Copiar",
    copied: "Copiado",
    copyWhat: (what) => `Copiar ${what}`,
    copiedWhat: (what) => `Copiado: ${what}`,
    copyNow: "Copie agora: não será mostrado de novo.",

    signOut: "Sair",
    theme: "Tema",
    themes: { light: "Tema claro", dark: "Tema escuro", system: "Tema do sistema" },

    months: "Meses",
    previousMonth: "Mês anterior",
    currentMonth: "Mês atual",
    nextMonth: "Próximo mês",

    noSellers: "Nenhum vendedor entrou ainda.",
    actions: "Ações",
    sales: (count, text) => plural(count, `${text} venda`, `${text} vendas`),
    noGoal: "Sem meta",
    goalReached: "Meta batida",
    place: (position) => `${position}º`,
    order: "Ordem",
    orders: { goal: "% da meta", net: "Valor líquido", sales: "Número de vendas" },
  },
});
