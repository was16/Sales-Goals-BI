import type { PeriodOption } from "@/lib/period";
import { defineTexts } from "@/lib/texts";

/** The choice of the days that the audit shows. */
export const periodTexts = defineTexts({
  en: {
    period: "Period",
    options: {
      today: "Today",
      yesterday: "Yesterday",
      "last-7-days": "Last 7 days",
      "last-30-days": "Last 30 days",
      "this-month": "This month",
      "last-month": "Last month",
      "this-year": "This year",
      all: "All time",
    } satisfies Record<PeriodOption, string>,
    between: (from: string, to: string) => `${from} to ${to}`,
    readyPeriods: "Ready periods",
    from: "From",
    to: "To",
    invalid: "Choose days from 2000 up to today.",
    apply: "Apply",
    /** From Monday. */
    shortWeekdays: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
  },
  "pt-BR": {
    period: "Período",
    options: {
      today: "Hoje",
      yesterday: "Ontem",
      "last-7-days": "Últimos 7 dias",
      "last-30-days": "Últimos 30 dias",
      "this-month": "Este mês",
      "last-month": "Mês passado",
      "this-year": "Este ano",
      all: "Todo o período",
    },
    between: (from, to) => `${from} a ${to}`,
    readyPeriods: "Períodos prontos",
    from: "De",
    to: "Até",
    invalid: "Escolha dias de 2000 até hoje.",
    apply: "Aplicar",
    shortWeekdays: ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"],
  },
});
