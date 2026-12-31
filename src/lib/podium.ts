/** The first three of a ranking, highest first, whose result is above zero. */
export function splitPodium<Seller extends { aboveZero: boolean }>(sellers: readonly Seller[]) {
  const first = sellers.slice(0, 3).findIndex(({ aboveZero }) => !aboveZero);
  const count = first === -1 ? Math.min(3, sellers.length) : first;
  return { podium: sellers.slice(0, count), others: sellers.slice(count) };
}

const PLACES = ["1st", "2nd", "3rd"];

/** For example, "1st". Two sellers can share a position, but nobody on the podium is after the 3rd. */
export function placeText(position: number) {
  return PLACES[position - 1];
}
