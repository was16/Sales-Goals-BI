import { describe, expect, it } from "vitest";
import { placeText, splitPodium } from "@/lib/podium";
import { rankSellers } from "@/server/dashboard/view";

/** Sellers in the order of the ranking, by whether their result is above zero. */
const sellers = (...above: boolean[]) => above.map((aboveZero, index) => ({ id: index + 1, aboveZero }));

function split(...above: boolean[]) {
  const { podium, others } = splitPodium(sellers(...above));
  return [podium.map(({ id }) => id), others.map(({ id }) => id)];
}

describe("splitPodium", () => {
  it.each([
    ["the first three of five", [true, true, true, true, true], [1, 2, 3], [4, 5]],
    ["only one above zero", [true, false, false], [1], [2, 3]],
    ["none above zero", [false, false], [], [1, 2]],
    ["fewer than three", [true, true], [1, 2], []],
    ["nobody", [], [], []],
  ])("%s", (_, above, podium, others) => {
    expect(split(...above)).toEqual([podium, others]);
  });

  const totals = { sold: 0, returned: 0, sale_count: 0, return_count: 0, full_return_count: 0, goal: null };

  it("leaves the fourth of four tied sellers in the list, also as 1st", () => {
    const tied = ["Ana", "Bia", "Caio", "Dora"].map((name) => ({ ...totals, name, sold: 10 }));
    const { podium, others } = splitPodium(rankSellers(tied, "net", "desc"));
    expect(podium.map(({ name, position }) => [name, position])).toEqual([
      ["Ana", 1],
      ["Bia", 1],
      ["Caio", 1],
    ]);
    expect(others.map(({ name, position }) => [name, position])).toEqual([["Dora", 1]]);
  });

  it("follows the chosen order: first by net, also without counted sales", () => {
    const ranking = [
      { ...totals, name: "Ana", sold: 100, sale_count: 1, full_return_count: 1 },
      { ...totals, name: "Bia", sold: 50, sale_count: 1 },
    ];
    const byNet = splitPodium(rankSellers(ranking, "net", "desc")).podium;
    expect(byNet.map(({ name, saleCount }) => [name, saleCount])).toEqual([
      ["Ana", 0],
      ["Bia", 1],
    ]);
    const bySales = splitPodium(rankSellers(ranking, "sales", "desc"));
    expect(bySales.podium.map(({ name }) => name)).toEqual(["Bia"]);
    expect(bySales.others.map(({ name }) => name)).toEqual(["Ana"]);
  });
});

it("names the places", () => {
  expect([1, 2, 3].map(placeText)).toEqual(["1st", "2nd", "3rd"]);
});
