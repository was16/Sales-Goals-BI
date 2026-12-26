type Seller = { id: string; display_name: string };
type Goal = { seller_id: string | null; target_amount: number };

// Whole cents, because sums of decimals are not exact.
const toCents = (amount: number) => Math.round(amount * 100);

/** The goals of one month. Amounts are null where there is no goal. */
export function summarizeGoals(sellers: Seller[], goals: Goal[]) {
  const amounts = new Map(goals.map((goal) => [goal.seller_id, goal.target_amount]));
  const companyAmount = amounts.get(null) ?? null;
  const sellerGoals = sellers.map(({ id, display_name }) => ({
    id,
    name: display_name,
    amount: amounts.get(id) ?? null,
  }));
  const totalCents = sellerGoals.reduce((sum, { amount }) => sum + toCents(amount ?? 0), 0);

  return {
    companyAmount,
    sellers: sellerGoals,
    sellerTotal: totalCents / 100,
    /** Negative when the sellers are below the company goal; null without a company goal. */
    difference: companyAmount === null ? null : (totalCents - toCents(companyAmount)) / 100,
  };
}
