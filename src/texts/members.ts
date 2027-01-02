import { defineTexts } from "@/lib/texts";

export const membersTexts = defineTexts({
  en: {
    title: "Members",
    description: (organization: string) => `People with access to ${organization}.`,
    name: "Name",
    role: "Role",
    access: "Access",
    ownerAccess: "Everything",
    managerAccess: "Everything, except invitations and the webhook",
    sellerAccess: (granted: string, all: string) => `${granted} of ${all} permissions`,
    permissions: "Permissions",
    permissionsOf: (name: string) => `Permissions of ${name}`,
    permissionsSaved: (name: string) => `Permissions of ${name} saved.`,
    sellersAlwaysSee: "Sellers can always see their own sales and returns.",

    invite: "Invite",
    inviteDescription:
      "Create a link and send it yourself. It works once, for 7 days, and only for the email you enter.",
    email: "Email",
    createLink: "Create link",
    linkFor: (email: string) => `Invitation link for ${email}`,
    done: "Done",

    pending: "Pending invitations",
    pendingDescription: "A link works once, for 7 days, and only for its email.",
    nonePending: "No pending invitations.",
    expired: "Expired",
    expires: (day: string) => `Expires ${day}`,
    revoke: "Revoke",
    revokeInvitation: (email: string) => `Revoke the invitation for ${email}`,
  },
  "pt-BR": {
    title: "Membros",
    description: (organization) => `Pessoas com acesso a ${organization}.`,
    name: "Nome",
    role: "Função",
    access: "Acesso",
    ownerAccess: "Tudo",
    managerAccess: "Tudo, exceto os convites e o webhook",
    sellerAccess: (granted, all) => `${granted} de ${all} permissões`,
    permissions: "Permissões",
    permissionsOf: (name) => `Permissões de ${name}`,
    permissionsSaved: (name) => `Permissões de ${name} salvas.`,
    sellersAlwaysSee: "Os vendedores sempre podem ver as próprias vendas e devoluções.",

    invite: "Convidar",
    inviteDescription:
      "Crie um link e envie você mesmo. Ele funciona uma vez, por 7 dias, e só para o email informado.",
    email: "Email",
    createLink: "Criar link",
    linkFor: (email) => `Link de convite para ${email}`,
    done: "Concluir",

    pending: "Convites pendentes",
    pendingDescription: "Um link funciona uma vez, por 7 dias, e só para o email dele.",
    nonePending: "Nenhum convite pendente.",
    expired: "Expirado",
    expires: (day) => `Expira em ${day}`,
    revoke: "Revogar",
    revokeInvitation: (email) => `Revogar o convite para ${email}`,
  },
});
