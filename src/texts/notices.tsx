import type { ReactNode } from "react";
import { defineTexts } from "@/lib/texts";

/** About blocked attempts. Who and what come from the texts of the audit, already as sentences. */
export const noticesTexts = defineTexts({
  en: {
    title: "Notices",
    attempt: (organization: ReactNode) => <>Blocked attempt in {organization}</>,
    recorded: (count: number, text: string, day: string, time: string) =>
      count === 1
        ? `Recorded on ${day} at ${time}.`
        : `Recorded ${text} times, the last on ${day} at ${time}.`,
    seeAudit: "See the audit",
    dismiss: "Dismiss",
    dismissNotice: (organization: string) => `Dismiss the notice of ${organization}`,
  },
  "pt-BR": {
    title: "Avisos",
    attempt: (organization) => <>Tentativa bloqueada em {organization}</>,
    recorded: (count, text, day, time) =>
      count === 1
        ? `Registrada em ${day}, às ${time}.`
        : `Registrada ${text} vezes, a última em ${day}, às ${time}.`,
    seeAudit: "Ver a auditoria",
    dismiss: "Dispensar",
    dismissNotice: (organization) => `Dispensar o aviso de ${organization}`,
  },
});
