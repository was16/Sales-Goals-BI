import type { ReactNode } from "react";
import { defineTexts, plural } from "@/lib/texts";

/** The cards and the dialogs of the webhook and of the TV link. */
export const integrationsTexts = defineTexts({
  en: {
    title: "Integrations",
    isActive: "Active",
    isNotConnected: "Not connected",
    configure: "Configure",
    configureWhat: (name: string) => `Configure ${name}`,

    // Webhook
    webhook: "Sales webhook",
    webhookDescription: "Another system sends each sale here as it happens.",
    webhookDetails:
      "Another system can send each sale here as it happens. The sale gets the date of the day it arrives.",
    noActiveTokens: "No active tokens",
    activeTokens: (count: number, text: string) =>
      plural(count, `${text} active token`, `${text} active tokens`),
    address: "Address",
    theAddress: "the address",
    tokens: "Tokens",
    tokensDescription: "Each token authorizes one system to record sales. Days are in UTC.",
    noTokens: "No tokens yet.",
    createdOn: (day: string) => `Created ${day} (UTC)`,
    revoked: "Revoked",
    dayInUtc: (day: string) => `${day} (UTC)`,
    label: "Label",
    labelExample: "Store system",
    createToken: "Create token",
    newToken: (label: string) => `New token for ${label}`,
    theNewToken: (label: string) => `the new token for ${label}`,
    revoke: "Revoke",
    revokeToken: (label: string) => `Revoke the token ${label}`,
    revokeQuestion: (label: string) =>
      `Revoke the token ${label}? Calls with it will be refused. This cannot be undone.`,
    sellerCodes: "Seller codes",
    sellerCodesDescription:
      "The seller_code of a call says who made the sale. A code never changes, and gives access to nothing.",
    theCodeOf: (seller: string) => `the code of ${seller}`,
    cannotRecord: "Cannot record sales",
    permissions: "Permissions",
    permissionsOf: (seller: string) => `Permissions of ${seller}`,
    example: "Example call",
    exampleNote: "For a Bash terminal. Replace YOUR_TOKEN, and use a new external_id for each sale.",
    itemsNote:
      "A sale has from 1 to 50 items, each one with a different product, and its amount is the sum of their prices.",
    /** `link` makes a link to the list of products. */
    codesNote: (link: (text: string) => ReactNode) => (
      <>The code of each product is in the {link("list of products")}.</>
    ),
    noProductsNote: (link: (text: string) => ReactNode) => (
      <>
        There are no products to sell yet. Create one in the {link("list of products")}, which has
        the code of each one, and use it instead of PRODUCT_CODE.
      </>
    ),
    testIsReal: "A test call records a real sale.",
    testNote:
      "It cannot be deleted, and the first sale locks the currency of the organization for good.",

    // TV link
    tv: "TV mode",
    tvDescription:
      "A full-screen page for the TV of the sales room, opened with a secret link and without an account.",
    tvDetails:
      "A full-screen page for the TV of the sales room, which opens it with a secret link and without an account.",
    whatTvShows: "What the TV of the link shows",
    parts: {
      showRanking: "Ranking",
      showCompany: "Company progress",
      showAmounts: "Show amounts of money",
    },
    amountsNote: "Off, the link gets only percentages.",
    orderOfRanking: "Order of the ranking",
    saveTvSettings: "Save the TV settings",
    tvSettingsSaved: "TV settings saved.",
    link: "Link",
    tvLink: "TV link",
    hasNoLink: "No link",
    hasLinkFrom: (day: string) => `Link created on ${day} (UTC)`,
    thereIsNoLink: "There is no link.",
    linkCreatedOn: (day: string) => `Link created on ${day} (UTC).`,
    newTvLink: "New TV link",
    theNewTvLink: "the new TV link",
    copyLinkNow: "Copy it now: it will not be shown again. Anyone with it can open the TV.",
    createLink: "Create link",
    replaceLink: "Create a new link",
    replaceQuestion: "Create a new link? The current one stops working on every TV.",
    turnOff: "Turn off",
    turnOffLink: "Turn off the TV link",
    turnOffQuestion: "Turn off the link? It stops working on every TV.",
    createInIntegrations: "Create one in Integrations",
    changeInIntegrations: "Change what it shows in Integrations",
  },
  "pt-BR": {
    title: "Integrações",
    isActive: "Ativo",
    isNotConnected: "Não conectado",
    configure: "Configurar",
    configureWhat: (name) => `Configurar ${name}`,

    webhook: "Webhook de vendas",
    webhookDescription: "Outro sistema envia cada venda para cá assim que ela acontece.",
    webhookDetails:
      "Outro sistema pode enviar cada venda para cá assim que ela acontece. A venda fica com a data do dia em que chega.",
    noActiveTokens: "Nenhum token ativo",
    activeTokens: (count, text) => plural(count, `${text} token ativo`, `${text} tokens ativos`),
    address: "Endereço",
    theAddress: "o endereço",
    tokens: "Tokens",
    tokensDescription: "Cada token autoriza um sistema a registrar vendas. Os dias estão em UTC.",
    noTokens: "Nenhum token ainda.",
    createdOn: (day) => `Criado em ${day} (UTC)`,
    revoked: "Revogado",
    dayInUtc: (day) => `${day} (UTC)`,
    label: "Nome do token",
    labelExample: "Sistema da loja",
    createToken: "Criar token",
    newToken: (label) => `Novo token para ${label}`,
    theNewToken: (label) => `o novo token para ${label}`,
    revoke: "Revogar",
    revokeToken: (label) => `Revogar o token ${label}`,
    revokeQuestion: (label) =>
      `Revogar o token ${label}? As chamadas com ele serão recusadas. Isso não pode ser desfeito.`,
    sellerCodes: "Códigos dos vendedores",
    sellerCodesDescription:
      "O seller_code de uma chamada diz quem fez a venda. Um código nunca muda e não dá acesso a nada.",
    theCodeOf: (seller) => `o código de ${seller}`,
    cannotRecord: "Não pode registrar vendas",
    permissions: "Permissões",
    permissionsOf: (seller) => `Permissões de ${seller}`,
    example: "Exemplo de chamada",
    exampleNote:
      "Para um terminal Bash. Substitua YOUR_TOKEN e use um external_id novo em cada venda.",
    itemsNote:
      "Uma venda tem de 1 a 50 itens, cada um com um produto diferente, e o valor dela é a soma dos preços.",
    codesNote: (link) => <>O código de cada produto está na {link("lista de produtos")}.</>,
    noProductsNote: (link) => (
      <>
        Ainda não há produtos para vender. Crie um na {link("lista de produtos")}, que mostra o
        código de cada um, e use-o no lugar de PRODUCT_CODE.
      </>
    ),
    testIsReal: "Uma chamada de teste registra uma venda real.",
    testNote: "Ela não pode ser apagada, e a primeira venda trava a moeda da empresa para sempre.",

    tv: "Modo TV",
    tvDescription:
      "Uma página em tela cheia para a TV da sala de vendas, aberta com um link secreto e sem conta.",
    tvDetails:
      "Uma página em tela cheia para a TV da sala de vendas, que a abre com um link secreto e sem conta.",
    whatTvShows: "O que a TV do link mostra",
    parts: {
      showRanking: "Ranking",
      showCompany: "Progresso da empresa",
      showAmounts: "Mostrar valores em dinheiro",
    },
    amountsNote: "Desligado, o link só recebe porcentagens.",
    orderOfRanking: "Ordem do ranking",
    saveTvSettings: "Salvar as configurações da TV",
    tvSettingsSaved: "Configurações da TV salvas.",
    link: "Link",
    tvLink: "Link da TV",
    hasNoLink: "Nenhum link",
    hasLinkFrom: (day) => `Link criado em ${day} (UTC)`,
    thereIsNoLink: "Não há nenhum link.",
    linkCreatedOn: (day) => `Link criado em ${day} (UTC).`,
    newTvLink: "Novo link da TV",
    theNewTvLink: "o novo link da TV",
    copyLinkNow:
      "Copie agora: ele não será mostrado de novo. Qualquer pessoa com o link pode abrir a TV.",
    createLink: "Criar link",
    replaceLink: "Criar um novo link",
    replaceQuestion: "Criar um novo link? O atual para de funcionar em todas as TVs.",
    turnOff: "Desligar",
    turnOffLink: "Desligar o link da TV",
    turnOffQuestion: "Desligar o link? Ele para de funcionar em todas as TVs.",
    createInIntegrations: "Criar um em Integrações",
    changeInIntegrations: "Mudar o que ele mostra em Integrações",
  },
});
