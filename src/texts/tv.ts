import { defineTexts } from "@/lib/texts";

/** What the TV shows, with the link and for a member. */
export const tvTexts = defineTexts({
  en: {
    title: "TV mode",
    reconnecting: "Reconnecting",
    deadLink: "This TV link does not work anymore. Ask an owner or manager for a new one.",
    noAccess: "You no longer have access to this page.",

    company: "Company",
    amountOfGoal: (amount: string, goal: string) => `${amount} of ${goal}`,
    isDayOff: "Today is a day off",
    today: "Today",
    todayAt: (percent: string) => `Today ${percent}`,
    todayReached: "Today's goal reached",
    ranking: "Ranking",
    page: (page: string, count: string) => `Page ${page} of ${count}`,
    noPosition: "No position",

    companyReachedMonth: "The company reached the goal of the month!",
    companyReachedDay: "The company reached today's goal!",
    sellerReachedMonth: (name: string) => `${name} reached the goal of the month!`,
    sellerReachedDay: (name: string) => `${name} reached today's goal!`,

    showAmounts: "Show amounts",
    hideAmounts: "Hide amounts",
    backToDashboard: "Back to the dashboard",
    fullScreen: "Full screen",
  },
  "pt-BR": {
    title: "Modo TV",
    reconnecting: "Reconectando",
    deadLink: "Este link da TV não funciona mais. Peça um novo a um dono ou gerente.",
    noAccess: "Você não tem mais acesso a esta página.",

    company: "Empresa",
    amountOfGoal: (amount, goal) => `${amount} de ${goal}`,
    isDayOff: "Hoje é folga",
    today: "Hoje",
    todayAt: (percent) => `Hoje ${percent}`,
    todayReached: "Meta de hoje batida",
    ranking: "Ranking",
    page: (page, count) => `Página ${page} de ${count}`,
    noPosition: "Sem posição",

    companyReachedMonth: "A empresa bateu a meta do mês!",
    companyReachedDay: "A empresa bateu a meta de hoje!",
    sellerReachedMonth: (name) => `${name} bateu a meta do mês!`,
    sellerReachedDay: (name) => `${name} bateu a meta de hoje!`,

    showAmounts: "Mostrar valores",
    hideAmounts: "Ocultar valores",
    backToDashboard: "Voltar ao dashboard",
    fullScreen: "Tela cheia",
  },
});
