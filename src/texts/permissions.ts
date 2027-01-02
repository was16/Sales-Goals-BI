import type { ConflictPage, Permission, PermissionGroup } from "@/lib/permissions";
import { defineTexts } from "@/lib/texts";

export const permissionsTexts = defineTexts({
  en: {
    groups: { sales: "Sales", dashboard: "Dashboard" } satisfies Record<PermissionGroup, string>,
    everythingIn: {
      sales: "Everything in Sales",
      dashboard: "Everything in Dashboard",
    } satisfies Record<PermissionGroup, string>,
    labels: {
      record_sales: "Record own sales",
      cancel_sales: "Cancel own sales on the same day",
      return_sales: "Return own sales",
      view_own_progress: "Own progress",
      view_company_progress: "Company progress",
      view_ranking: "Ranking",
      view_charts: "Charts",
      view_top_products: "Best-selling products",
    } satisfies Record<Permission, string>,
    notes: {
      record_sales: "Also applies to sales sent by the webhook. Without it, they are refused.",
      view_own_progress: "Their own sales, returns and goal.",
      view_company_progress: "The company total and goal, and the sales of today.",
      view_ranking:
        "The goals of the team: totals and goals of every seller, also of today in TV mode.",
      view_charts: "Company sales per day, and the total against the goal.",
      view_top_products:
        "The names of the products that the company sold most, and their amounts.",
    },

    // A permission that is on and shows what another one, which is off, would hide
    conflicts: {
      view_ranking: "Ranking shows their own numbers, although Own progress is off.",
      view_charts: "Charts show the company total, although Company progress is off.",
      view_top_products:
        "Best-selling products show the company total, although Company progress is off.",
    } satisfies Record<ConflictPage, string>,
    warningTitle: "This seller will still see hidden information",
    warnings: {
      view_ranking: "Ranking shows their own numbers.",
      view_charts: "Charts show the company total.",
      view_top_products: "Best-selling products show the company total.",
    } satisfies Record<ConflictPage, string>,
    /** `count` is how many permissions are in `hidden`. */
    stillSeesTotal: (hidden: string) => `This seller will see it there, even with ${hidden} off.`,
    stillSeesNumbers: (count: number, hidden: string) =>
      `This seller will see them there, even with ${hidden} off.`,
    keep: "Keep as it is",
    turnOn: (names: string) => `Turn on ${names} too`,
    turnOff: (names: string) => `Turn off ${names} too`,
    saved: "Permissions saved.",
  },
  "pt-BR": {
    groups: { sales: "Vendas", dashboard: "Dashboard" },
    everythingIn: { sales: "Tudo em Vendas", dashboard: "Tudo em Dashboard" },
    labels: {
      record_sales: "Registrar as próprias vendas",
      cancel_sales: "Cancelar as próprias vendas no mesmo dia",
      return_sales: "Devolver as próprias vendas",
      view_own_progress: "Próprio progresso",
      view_company_progress: "Progresso da empresa",
      view_ranking: "Ranking",
      view_charts: "Gráficos",
      view_top_products: "Mais vendidos",
    },
    notes: {
      record_sales: "Também vale para as vendas enviadas pelo webhook. Sem ela, são recusadas.",
      view_own_progress: "As próprias vendas, devoluções e meta.",
      view_company_progress: "O total e a meta da empresa, e as vendas de hoje.",
      view_ranking:
        "As metas da equipe: totais e metas de todos os vendedores, também os de hoje no modo TV.",
      view_charts: "As vendas da empresa por dia, e o total comparado com a meta.",
      view_top_products: "Os nomes dos produtos que a empresa mais vendeu, e os valores deles.",
    },

    conflicts: {
      view_ranking:
        "O Ranking mostra os números do próprio vendedor, mesmo com Próprio progresso desligado.",
      view_charts:
        "Os Gráficos mostram o total da empresa, mesmo com Progresso da empresa desligado.",
      view_top_products:
        "Mais vendidos mostra o total da empresa, mesmo com Progresso da empresa desligado.",
    },
    warningTitle: "Este vendedor ainda verá informações ocultas",
    warnings: {
      view_ranking: "O Ranking mostra os números do próprio vendedor.",
      view_charts: "Os Gráficos mostram o total da empresa.",
      view_top_products: "Mais vendidos mostra o total da empresa.",
    },
    stillSeesTotal: (hidden) =>
      `Este vendedor verá esse total ali, mesmo com ${hidden} desligado.`,
    stillSeesNumbers: (count, hidden) =>
      count === 1
        ? `Este vendedor verá esses números ali, mesmo com ${hidden} desligado.`
        : `Este vendedor verá esses números ali, mesmo com ${hidden} desligados.`,
    keep: "Deixar como está",
    turnOn: (names) => `Ligar também ${names}`,
    turnOff: (names) => `Desligar também ${names}`,
    saved: "Permissões salvas.",
  },
});
