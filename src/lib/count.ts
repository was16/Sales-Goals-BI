/** For example, "1 sale" or "39 sales". */
export function countText(count: number, noun: string) {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}
