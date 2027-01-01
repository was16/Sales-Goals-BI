import { compareGoals, percentFromAmount } from "@/lib/goal-shares";
import { toCents } from "@/lib/money";

type Seller = { id: string; display_name: string };
type Goal = { seller_id: string | null; target_amount: number };

/** The goals of one month. Amounts are null where there is no goal. */
export function summarizeGoals(sellers: Seller[], goals: Goal[]) {
  const amounts = new Map(goals.map((goal) => [goal.seller_id, goal.target_amount]));
  const companyAmount = amounts.get(null) ?? null;
  const companyCents = companyAmount === null ? null : toCents(companyAmount);
  const sellerGoals = sellers.map(({ id, display_name }) => {
    const amount = amounts.get(id) ?? null;
    return {
      id,
      name: display_name,
      amount,
      /** Of the company goal, as a percentage. Null without one of the two goals. */
      share:
        amount === null || companyCents === null
          ? null
          : percentFromAmount(toCents(amount), companyCents),
    };
  });
  const { totalCents, missingCents, aboveCents } = compareGoals(
    companyCents,
    sellerGoals.map(({ amount }) => (amount === null ? null : toCents(amount))),
  );

  return {
    companyAmount,
    sellers: sellerGoals,
    sellerTotal: totalCents / 100,
    /** How much the sellers are below the company goal. Zero without one, or without sellers. */
    missing: missingCents / 100,
    /** How much they are above it. */
    above: aboveCents / 100,
  };
}
