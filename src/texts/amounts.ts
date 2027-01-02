/** What is wrong with an amount or a percentage. The fields also say it while somebody types. */
export const AMOUNT_MESSAGES = {
  "Enter an amount like 50000.00, without commas.":
    "Digite um valor como 50000.00, com ponto nos centavos e sem vírgula.",
  "Enter an amount greater than zero.": "Digite um valor maior que zero.",
  "Enter an amount up to 9999999999.99.": "Digite um valor de até 9999999999.99.",
  "Enter a percentage like 25.00, without commas.":
    "Digite uma porcentagem como 25.00, com ponto nos decimais e sem vírgula.",
} as const satisfies Record<string, string>;
export type AmountMessage = keyof typeof AMOUNT_MESSAGES;
