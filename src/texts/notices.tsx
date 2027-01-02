import type { ReactNode } from "react";
import { defineTexts } from "@/lib/texts";

/** About attempts to see the amounts that the TV link hides. */
export const noticesTexts = defineTexts({
  en: {
    title: "Notices",
    attempt: (organization: ReactNode) => (
      <>Someone tried to see the hidden amounts on the TV of {organization}. It was blocked.</>
    ),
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
    attempt: (organization) => (
      <>
        Alguém tentou ver os valores ocultos na TV de {organization}. A tentativa foi bloqueada.
      </>
    ),
    recorded: (count, text, day, time) =>
      count === 1
        ? `Registrada em ${day}, às ${time}.`
        : `Registrada ${text} vezes, a última em ${day}, às ${time}.`,
    seeAudit: "Ver a auditoria",
    dismiss: "Dispensar",
    dismissNotice: (organization) => `Dispensar o aviso de ${organization}`,
  },
});
