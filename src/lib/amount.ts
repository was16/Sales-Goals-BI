// What is wrong with an amount. The server and the fields that check while typing say the same.
import type { AmountMessage } from "@/texts/amounts";

export const AMOUNT_MESSAGE =
  "Enter an amount like 50000.00, without commas." satisfies AmountMessage;
export const POSITIVE_MESSAGE = "Enter an amount greater than zero." satisfies AmountMessage;
export const MAX_MESSAGE = "Enter an amount up to 9999999999.99." satisfies AmountMessage;
