import type { ReactNode } from "react";
import { defineTexts } from "@/lib/texts";

/** The menu, the creation of an organization, the invitation and the roles. */
export const organizationTexts = defineTexts({
  en: {
    menu: "Menu",
    openMenu: "Open the menu",
    sections: { dashboard: "Dashboard", sales: "Sales", audit: "Audit", settings: "Settings" },
    organization: "Organization",
    currentOrganization: (name: string) => `Organization: ${name}`,
    newOrganization: "New organization",
    profileOf: (name: string, role: string) => `Your profile: ${name}, ${role}`,

    roles: { owner: "Owner", manager: "Manager", seller: "Seller" },
    /** In the middle of a sentence. */
    rolesInSentence: { owner: "owner", manager: "manager", seller: "seller" },

    createTitle: "Create an organization",
    createDescription:
      "You will be its owner. If your team already has one, ask its owner for an invitation link.",
    name: "Organization name",
    displayName: "Your display name",
    currency: "Currency",
    chooseCurrency: "Choose a currency",
    timeZone: "Time zone",
    chooseTimeZone: "Choose a time zone",
    create: "Create organization",

    invitation: "Invitation",
    alreadyMember: "You are already a member",
    roleNotChanged: "Your role has not changed.",
    open: "Open the organization",
    notAvailable: "Invitation not available",
    notValid: "This invitation is not valid for your account.",
    signedInAs: (email: ReactNode) => (
      <>
        You are signed in as {email}. If the invitation was sent to another address, sign out and use
        that account.
      </>
    ),
    joinTitle: (name: string) => `Join ${name}`,
    invitedAs: (role: string) => `You were invited as a ${role}.`,
    join: "Join",
  },
  "pt-BR": {
    menu: "Menu",
    openMenu: "Abrir o menu",
    sections: {
      dashboard: "Dashboard",
      sales: "Vendas",
      audit: "Auditoria",
      settings: "Configurações",
    },
    organization: "Empresa",
    currentOrganization: (name) => `Empresa: ${name}`,
    newOrganization: "Nova empresa",
    profileOf: (name, role) => `Seu perfil: ${name}, ${role}`,

    roles: { owner: "Dono", manager: "Gerente", seller: "Vendedor" },
    rolesInSentence: { owner: "dono", manager: "gerente", seller: "vendedor" },

    createTitle: "Criar uma empresa",
    createDescription:
      "Você será o dono dela. Se a sua equipe já tem uma, peça um link de convite ao dono.",
    name: "Nome da empresa",
    displayName: "Seu nome de exibição",
    currency: "Moeda",
    chooseCurrency: "Escolha uma moeda",
    timeZone: "Fuso horário",
    chooseTimeZone: "Escolha um fuso horário",
    create: "Criar empresa",

    invitation: "Convite",
    alreadyMember: "Você já é membro",
    roleNotChanged: "Sua função não mudou.",
    open: "Abrir a empresa",
    notAvailable: "Convite indisponível",
    notValid: "Este convite não é válido para a sua conta.",
    signedInAs: (email) => (
      <>
        Você entrou como {email}. Se o convite foi enviado para outro endereço, saia e use aquela
        conta.
      </>
    ),
    joinTitle: (name) => `Entrar em ${name}`,
    invitedAs: (role) => `Você foi convidado como ${role}.`,
    join: "Entrar",
  },
});
