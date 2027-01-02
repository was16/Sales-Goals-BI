import type { ReactNode } from "react";
import { defineTexts, plural } from "@/lib/texts";

export const dashboardTexts = defineTexts({
  en: {
    title: "Dashboard",
    tvMode: "TV mode",
    yourMonth: "Your month",
    yourGoal: "Your goal",
    company: "Company",
    companyGoal: "Company goal",

    // The numbers of the month
    netAmount: "Net amount",
    noGoalThisMonth: "No goal for this month.",
    netOfGoal: (net: ReactNode, goal: string) => (
      <>
        Net {net} of {goal}
      </>
    ),
    left: (amount: string) => `${amount} left`,
    aboveGoal: (amount: string) => `${amount} above the goal`,
    daysPassed: (percent: string) => `${percent} of the working days passed`,
    daysPassedWithToday: (percent: string) => `${percent} of the working days passed, with today`,
    sold: "Sold",
    returned: "Returned",
    returns: (count: number, text: string) =>
      plural(count, `${text} return`, `${text} returns`),
    fullReturns: "Sales returned in full do not count.",

    today: "Today",
    netToday: (amount: string) => `${amount} today`,
    todayIsDayOff: "Today is a day off.",
    todayGoal: (amount: string) => `Today's goal: ${amount}`,
    nextDaysGoal: (amount: string) => `Goal for each of the next working days: ${amount}`,
    reachedBefore: "The goal of the month was reached before today.",
    reachedToday: "The goal of the month was reached today.",
    reopened:
      "Returns of today brought the month below its goal. Daily goals start again on the next working day.",
    reopenedOnLastDay:
      "Returns of today brought the month below its goal, and today is the last working day.",
    monthIsOver: "No more working days this month.",
    noDaysLeft: "No more working days this month",
    lastDay: "Today is the last working day",
    daysLeft: (count: number, text: string) =>
      plural(count, `${text} working day left`, `${text} working days left`),
    daysLeftWithToday: (count: number, text: string) =>
      plural(
        count,
        `${text} working day left, including today`,
        `${text} working days left, including today`,
      ),

    forecast: "Forecast",
    currentRate: "At the current rate",
    ofGoal: (percent: string) => `${percent} of the goal`,
    daysAreOver: "The working days of the month are over",
    noForecast: "No forecast yet",

    // The goals of the team
    teamGoals: "Team goals",
    fullReturnsInOrder: "Sales returned in full do not count in this order.",
    highestFirst: "Highest first. Change to lowest first",
    lowestFirst: "Lowest first. Change to highest first",
    percentOfGoal: (percent: string, goal: string) => `${percent} of ${goal}`,
    sellerAt: (position: string, name: string) => `Position ${position}, ${name}.`,
    sellerWithoutPosition: (name: string) => `No position, ${name}.`,
    goal: "Goal",
    percentageOfGoal: "Percentage of the goal",
    leftToGoal: "Left",
    aboveTheGoal: "Above the goal",

    // The best-selling products
    topProducts: "Best-selling products",
    topProductsNote: "Products that came back do not count.",
    orderOfProducts: "Order of the products",
    byCount: "Number of sales",
    byAmount: "Amount",
    noProducts: "No products were sold in this month.",

    // The charts
    views: { daily: "Daily", accumulated: "Accumulated", table: "Table" },
    whatChartShows: "What the chart shows",
    salesPerDay: "Sales per day",
    accumulated: "Accumulated",
    numbersOfDays: "Numbers of each day",
    day: "Day",
    dailyGoal: "Daily goal",
    evenPace: "Even pace",
    dayOff: "Day off",
    reached: "Reached",
    netLegend: "Net amount: sold − returned",
    paceLegend: "Even pace to the goal",
    dailyChart: "Sales per day, net amount",
    accumulatedChart: "Accumulated net amount",
  },
  "pt-BR": {
    title: "Dashboard",
    tvMode: "Modo TV",
    yourMonth: "Seu mês",
    yourGoal: "Sua meta",
    company: "Empresa",
    companyGoal: "Meta da empresa",

    netAmount: "Valor líquido",
    noGoalThisMonth: "Sem meta para este mês.",
    netOfGoal: (net, goal) => (
      <>
        Líquido: {net} de {goal}
      </>
    ),
    left: (amount) => `Faltam ${amount}`,
    aboveGoal: (amount) => `${amount} acima da meta`,
    daysPassed: (percent) => `${percent} dos dias úteis já passaram`,
    daysPassedWithToday: (percent) => `${percent} dos dias úteis já passaram, contando hoje`,
    sold: "Vendido",
    returned: "Devolvido",
    returns: (count, text) => plural(count, `${text} devolução`, `${text} devoluções`),
    fullReturns: "Vendas totalmente devolvidas não contam.",

    today: "Hoje",
    netToday: (amount) => `${amount} hoje`,
    todayIsDayOff: "Hoje é folga.",
    todayGoal: (amount) => `Meta de hoje: ${amount}`,
    nextDaysGoal: (amount) => `Meta de cada um dos próximos dias úteis: ${amount}`,
    reachedBefore: "A meta do mês foi batida antes de hoje.",
    reachedToday: "A meta do mês foi batida hoje.",
    reopened:
      "As devoluções de hoje deixaram o mês abaixo da meta. As metas do dia voltam no próximo dia útil.",
    reopenedOnLastDay:
      "As devoluções de hoje deixaram o mês abaixo da meta, e hoje é o último dia útil.",
    monthIsOver: "Não há mais dias úteis neste mês.",
    noDaysLeft: "Não há mais dias úteis neste mês",
    lastDay: "Hoje é o último dia útil",
    daysLeft: (count, text) =>
      plural(count, `Falta ${text} dia útil`, `Faltam ${text} dias úteis`),
    daysLeftWithToday: (count, text) =>
      plural(
        count,
        `Falta ${text} dia útil, contando hoje`,
        `Faltam ${text} dias úteis, contando hoje`,
      ),

    forecast: "Previsão",
    currentRate: "No ritmo atual",
    ofGoal: (percent) => `${percent} da meta`,
    daysAreOver: "Os dias úteis do mês acabaram",
    noForecast: "Ainda sem previsão",

    teamGoals: "Metas da equipe",
    fullReturnsInOrder: "Vendas totalmente devolvidas não contam nesta ordem.",
    highestFirst: "Maiores primeiro. Mudar para menores primeiro",
    lowestFirst: "Menores primeiro. Mudar para maiores primeiro",
    percentOfGoal: (percent, goal) => `${percent} de ${goal}`,
    sellerAt: (position, name) => `Posição ${position}, ${name}.`,
    sellerWithoutPosition: (name) => `Sem posição, ${name}.`,
    goal: "Meta",
    percentageOfGoal: "Porcentagem da meta",
    leftToGoal: "Quanto falta",
    aboveTheGoal: "Acima da meta",

    topProducts: "Mais vendidos",
    topProductsNote: "Produtos devolvidos não contam.",
    orderOfProducts: "Ordem dos produtos",
    byCount: "Número de vendas",
    byAmount: "Valor",
    noProducts: "Nenhum produto foi vendido neste mês.",

    views: { daily: "Por dia", accumulated: "Acumulado", table: "Tabela" },
    whatChartShows: "O que o gráfico mostra",
    salesPerDay: "Vendas por dia",
    accumulated: "Acumulado",
    numbersOfDays: "Números de cada dia",
    day: "Dia",
    dailyGoal: "Meta do dia",
    evenPace: "Ritmo constante",
    dayOff: "Folga",
    reached: "Batida",
    netLegend: "Valor líquido: vendido − devolvido",
    paceLegend: "Ritmo constante até a meta",
    dailyChart: "Vendas por dia, valor líquido",
    accumulatedChart: "Valor líquido acumulado",
  },
});
