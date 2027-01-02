import { AMOUNT_MESSAGES } from "./amounts";

/** The messages of the server. Each English sentence is the identity of its message. */
export const MESSAGES = {
  ...AMOUNT_MESSAGES,

  // Any form
  "Something went wrong. Please try again.": "Algo deu errado. Tente novamente.",
  "Check this value.": "Confira este valor.",
  "Enter a name.": "Digite um nome.",
  "Use at least 2 characters.": "Use pelo menos 2 caracteres.",
  "Use at least one visible character.": "Use pelo menos um caractere visível.",
  "Use 1 to 80 characters.": "Use de 1 a 80 caracteres.",
  "Use at most 30 characters.": "Use no máximo 30 caracteres.",
  "Use at most 40 characters.": "Use no máximo 40 caracteres.",
  "Use at most 80 characters.": "Use no máximo 80 caracteres.",
  "Use at most 120 characters.": "Use no máximo 120 caracteres.",
  "Use at most 200 characters.": "Use no máximo 200 caracteres.",
  "Use at most 254 characters.": "Use no máximo 254 caracteres.",
  "You no longer have permission to do this.": "Você não tem mais permissão para fazer isso.",
  "This person is not a seller in this organization.": "Esta pessoa não é vendedora nesta empresa.",
  "Choose a seller.": "Escolha um vendedor.",
  "Choose a product.": "Escolha um produto.",
  "This product was not found.": "Este produto não foi encontrado.",

  // Account
  "Enter a valid email address.": "Digite um email válido.",
  "Enter your password.": "Digite sua senha.",
  "Use at least 8 characters.": "Use pelo menos 8 caracteres.",
  "Use a shorter password.": "Use uma senha mais curta.",
  "Choose a stronger password.": "Escolha uma senha mais forte.",
  "Wrong email or password.": "Email ou senha incorretos.",
  "Confirm your email first. Check your inbox for the link.":
    "Confirme seu email primeiro. O link está na sua caixa de entrada.",
  "Too many attempts. Please wait a few minutes.": "Muitas tentativas. Aguarde alguns minutos.",

  // Profile
  "Choose a language.": "Escolha um idioma.",
  "Use 2 to 80 characters.": "Use de 2 a 80 caracteres.",
  "Your name was saved, but the language could not be changed here. Try again.":
    "Seu nome foi salvo, mas não foi possível mudar o idioma aqui. Tente novamente.",
  "The language could not be changed here. Try again.":
    "Não foi possível mudar o idioma aqui. Tente novamente.",

  // Company
  "Choose a currency.": "Escolha uma moeda.",
  "Choose a time zone from the list.": "Escolha um fuso horário da lista.",
  "Use only digits, spaces and + ( ) . -": "Use apenas números, espaços e + ( ) . -",
  "Enter at least one digit.": "Digite pelo menos um número.",
  "Start with http:// or https://.": "Comece com http:// ou https://.",
  "The currency cannot change once there are goals or sales.":
    "A moeda não pode mudar depois que há metas ou vendas.",
  "Check the details and try again.": "Confira os dados e tente novamente.",
  "Choose a role.": "Escolha uma função.",

  // Working calendar
  "Choose at least one day.": "Escolha pelo menos um dia.",
  "Choose a date from 2000 to 2099.": "Escolha uma data entre 2000 e 2099.",
  "Choose a type.": "Escolha um tipo.",
  "Only days off can repeat.": "Só as folgas podem se repetir.",
  "This date is over. Choose today or a later one.":
    "Esta data já passou. Escolha hoje ou uma data futura.",
  "This date is already in the list. Remove it first.":
    "Esta data já está na lista. Remova-a primeiro.",

  // Goals
  "Choose a valid month.": "Escolha um mês válido.",
  "Something is wrong with the list of goals. Reload the page and try again.":
    "Há algo errado com a lista de metas. Recarregue a página e tente novamente.",
  "This month is closed, so its goals cannot change.":
    "Este mês está encerrado, então as metas dele não podem mudar.",

  // Products
  "Use 1 to 40 letters, digits, dots, hyphens or underscores.":
    "Use de 1 a 40 letras sem acento, números, pontos, hifens ou sublinhados.",
  "Another product has this name.": "Outro produto já tem este nome.",
  "Another product has this code.": "Outro produto já tem este código.",
  "An organization can have up to 1,000 products, archived ones included.":
    "Uma empresa pode ter até 1.000 produtos, incluindo os arquivados.",

  // Sales
  "Enter a sale number like 1042.": "Digite o número da venda, como 1042.",
  "Add from 1 to 50 products.": "Adicione de 1 a 50 produtos.",
  "This product is already in the sale.": "Este produto já está na venda.",
  "This product was archived.": "Este produto foi arquivado.",
  "Choose at least one product.": "Escolha pelo menos um produto.",
  "This was already returned.": "Este produto já foi devolvido.",
  "The refund is higher than the value of these products.":
    "O reembolso é maior que o valor destes produtos.",
  "This sale was not found.": "Esta venda não foi encontrada.",
  "This was already canceled.": "O cancelamento já foi feito.",
  "The day is over, so this can no longer be canceled.":
    "O dia já terminou, então não é mais possível cancelar.",
  "This sale has a return, so it cannot be canceled.":
    "Esta venda tem uma devolução, então não pode ser cancelada.",
  "Returns start on the day after the sale. Until then, cancel the sale instead.":
    "As devoluções só são possíveis a partir do dia seguinte ao da venda. Até lá, cancele a venda.",
  "The return is higher than the amount left.": "A devolução é maior que o valor restante.",
  "The total goes up to 9999999999.99.": "O total pode ser de até 9999999999.99.",
  "This page is out of date. Reload it and try again.":
    "Esta página está desatualizada. Recarregue-a e tente novamente.",

  // Integrations
  "This token was not found.": "Este token não foi encontrado.",
  "Show the ranking, the company, or both.": "Mostre o ranking, a empresa ou os dois.",
  "Choose an order.": "Escolha uma ordem.",
} as const satisfies Record<string, string>;
export type Message = keyof typeof MESSAGES;
