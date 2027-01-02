import { defineTexts } from "@/lib/texts";

export const goalsTexts = defineTexts({
  en: {
    title: "Goals",
    companyGoal: "Company goal",
    noCompanyGoal: "No company goal",
    edit: "Edit goals",
    closed: "This month is closed.",

    total: "Total of the sellers",
    missing: (amount: string) => `Missing ${amount}`,
    above: (amount: string) => `${amount} above the company goal`,
    matches: "The seller goals match the company goal",
    /** The same, in one sentence, for screen readers. */
    totalIs: (total: string) => `Total of the sellers: ${total}.`,
    totalMisses: (total: string, missing: string) =>
      `Total of the sellers: ${total}. Missing ${missing}.`,
    totalIsAbove: (total: string, above: string) =>
      `Total of the sellers: ${total}. ${above} above the company goal.`,
    totalMatches: (total: string) =>
      `Total of the sellers: ${total}. The seller goals match the company goal.`,

    goalsOfSellers: "Goals of the sellers",
    shareOfCompany: (percent: string) => `${percent} of the company goal`,
    share: "Share (%)",
    shareOf: (name: string) => `Share of ${name}, in percent`,
    goal: "Goal",
    goalOf: (name: string) => `Goal of ${name}`,

    save: "Save goals",
    saved: "Goals saved.",
    below: (missing: string) =>
      `The seller goals are ${missing} below the company goal. Someone may have changed other goals of this month: Cancel shows the current ones.`,
    leaveQuestion: "Leave without saving? What you changed will be lost.",
  },
  "pt-BR": {
    title: "Metas",
    companyGoal: "Meta da empresa",
    noCompanyGoal: "Sem meta da empresa",
    edit: "Editar metas",
    closed: "Este mês está encerrado.",

    total: "Total dos vendedores",
    missing: (amount) => `Faltam ${amount}`,
    above: (amount) => `${amount} acima da meta da empresa`,
    matches: "As metas dos vendedores somam a meta da empresa",
    totalIs: (total) => `Total dos vendedores: ${total}.`,
    totalMisses: (total, missing) => `Total dos vendedores: ${total}. Faltam ${missing}.`,
    totalIsAbove: (total, above) =>
      `Total dos vendedores: ${total}. São ${above} acima da meta da empresa.`,
    totalMatches: (total) =>
      `Total dos vendedores: ${total}. As metas dos vendedores somam a meta da empresa.`,

    goalsOfSellers: "Metas dos vendedores",
    shareOfCompany: (percent) => `${percent} da meta da empresa`,
    share: "Parte (%)",
    shareOf: (name) => `Parte de ${name}, em porcentagem`,
    goal: "Meta",
    goalOf: (name) => `Meta de ${name}`,

    save: "Salvar metas",
    saved: "Metas salvas.",
    below: (missing) =>
      `As metas dos vendedores estão ${missing} abaixo da meta da empresa. Alguém pode ter mudado outras metas deste mês: Cancelar mostra as atuais.`,
    leaveQuestion: "Sair sem salvar? O que você mudou será perdido.",
  },
});
