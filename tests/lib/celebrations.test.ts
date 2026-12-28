import { describe, expect, it } from "vitest";
import { nextCelebrations, stillVisible, type Celebration, type Memory } from "@/lib/celebrations";

type Numbers = NonNullable<Parameters<typeof nextCelebrations>[1]>;
/** The month and the day: true when reached, null without a goal. */
type Goals = [month: boolean | null, day: boolean | null];

const TODAY = "2026-12-28";
const goalsOf = ([month, day]: Goals) => ({
  month: month === null ? null : { reached: month },
  day: day === null ? null : { reached: day },
});
const seller = (key: string, goals: Goals, name = key) => ({ key, name, ...goalsOf(goals) });

function numbers(ranking: Numbers["ranking"], company: Goals | null = null, day = TODAY): Numbers {
  return { day, ranking, company: company && goalsOf(company) };
}

/** What each answer celebrates, on a page that gets them in this order. */
function run(...answers: (Numbers | null)[]) {
  let memory: Memory | null = null;
  return answers.map((answer) => {
    const next = nextCelebrations(memory, answer);
    memory = next.memory;
    return next.celebrations.map(({ name, period }) => `${name ?? "the company"}: ${period}`);
  });
}

describe("nextCelebrations", () => {
  it("does not celebrate what the first answer already has", () => {
    expect(run(numbers([seller("Ana", [true, true])], [true, true]))).toEqual([[]]);
  });

  it("celebrates the goal of the day, and later the one of the month", () => {
    expect(
      run(
        numbers([seller("Ana", [false, false])], [false, false]),
        numbers([seller("Ana", [false, true])], [false, false]),
        numbers([seller("Ana", [true, true])], [false, true]),
        numbers([seller("Ana", [true, true])], [true, true]),
      ),
    ).toEqual([[], ["Ana: day"], ["Ana: month", "the company: day"], ["the company: month"]]);
  });

  it("celebrates only the month when both are reached at once, and remembers both", () => {
    expect(
      run(
        numbers([seller("Ana", [false, false])]),
        numbers([seller("Ana", [true, true])]),
        numbers([seller("Ana", [false, false])]),
        numbers([seller("Ana", [false, true])]),
      ),
    ).toEqual([[], ["Ana: month"], [], []]);
  });

  it("follows the order of the ranking, and then the company", () => {
    expect(
      run(
        numbers([seller("Ana", [false, false]), seller("Bia", [false, false])], [false, false]),
        numbers([seller("Bia", [true, true]), seller("Ana", [false, true])], [true, true]),
      ),
    ).toEqual([[], ["Bia: month", "Ana: day", "the company: month"]]);
  });

  it("tells apart sellers with the same name", () => {
    expect(
      run(
        numbers([seller("1", [true, null], "Ana"), seller("2", [false, null], "Ana")]),
        numbers([seller("2", [true, null], "Ana"), seller("1", [true, null], "Ana")]),
      ),
    ).toEqual([[], ["Ana: month"]]);
  });

  it("celebrates each goal once, even if it is undone and reached again", () => {
    const open = numbers([seller("Ana", [false, false])]);
    const reached = numbers([seller("Ana", [false, true])]);
    expect(run(open, reached, open, reached)).toEqual([[], ["Ana: day"], [], []]);
    // Also when it was reached before the page opened.
    expect(run(reached, open, reached)).toEqual([[], [], []]);
  });

  it("does not celebrate the first answer of a new day, but the next ones", () => {
    const nextDay = "2026-12-29";
    expect(
      run(
        numbers([seller("Ana", [false, true]), seller("Bia", [false, false])]),
        numbers([seller("Ana", [false, false]), seller("Bia", [true, true])], null, nextDay),
        numbers([seller("Ana", [false, true]), seller("Bia", [true, true])], null, nextDay),
      ),
    ).toEqual([[], [], ["Ana: day"]]);
  });

  it("remembers the goal of the month on the next day, but not in the next month", () => {
    const answers = (day: string) => [
      numbers([seller("Ana", [false, null])]),
      numbers([seller("Ana", [true, null])]),
      numbers([seller("Ana", [false, null])], null, day),
      numbers([seller("Ana", [true, null])], null, day),
    ];
    expect(run(...answers("2026-12-29"))).toEqual([[], ["Ana: month"], [], []]);
    expect(run(...answers("2027-01-01"))).toEqual([[], ["Ana: month"], [], ["Ana: month"]]);
  });

  it("does not celebrate a part, a seller or a goal that was not in the last answer", () => {
    expect(
      run(
        numbers(null, null),
        numbers([seller("Ana", [true, true])], null),
        numbers([seller("Ana", [true, true]), seller("Bia", [true, null])], [true, true]),
        numbers([seller("Ana", [true, true]), seller("Bia", [true, true])], [true, true]),
      ),
    ).toEqual([[], [], [], []]);
  });

  it("celebrates a goal that was lowered", () => {
    expect(
      run(numbers([seller("Ana", [false, null])]), numbers([seller("Ana", [true, null])])),
    ).toEqual([[], ["Ana: month"]]);
  });

  it("does nothing when nothing changed", () => {
    const same = numbers([seller("Ana", [true, false])], [false, false]);
    expect(run(same, same, same)).toEqual([[], [], []]);
  });

  it("starts again after the access ended", () => {
    expect(
      run(
        numbers([seller("Ana", [false, false])]),
        null,
        numbers([seller("Ana", [true, true])]),
      ),
    ).toEqual([[], [], []]);
  });

  it("celebrates what was reached during a lost connection, on the same day", () => {
    // A failed answer has no numbers, so the page does not call the function.
    const before = numbers([seller("Ana", [false, false])]);
    expect(run(before, numbers([seller("Ana", [false, true])]))).toEqual([[], ["Ana: day"]]);
    expect(run(before, numbers([seller("Ana", [false, true])], null, "2026-12-29"))).toEqual([[], []]);
  });
});

describe("stillVisible", () => {
  const goals: Goals = [true, true];
  const ana: Celebration = { key: "1", name: "Ana", period: "month" };
  const otherAna: Celebration = { key: "2", name: "Ana", period: "day" };
  const company: Celebration = { key: null, name: null, period: "month" };
  const queue = [ana, otherAna, company];
  const sellers = [seller("2", goals, "Ana"), seller("1", goals, "Ana")];

  it("keeps the same celebrations, in the same order, while everything is there", () => {
    const visible = stillVisible(queue, numbers(sellers, goals));
    expect(visible).toEqual(queue);
    // The same object, so that the one on the screen does not start its 8 seconds again.
    expect(visible[0]).toBe(ana);
  });

  it("removes the ones of the ranking, or of the company, when that part leaves", () => {
    expect(stillVisible(queue, numbers(null, goals))).toEqual([company]);
    expect(stillVisible(queue, numbers(sellers))).toEqual([ana, otherAna]);
  });

  it("removes only the ones of the seller who left", () => {
    expect(stillVisible(queue, numbers([seller("2", goals, "Ana")], goals))).toEqual([otherAna, company]);
  });

  it("removes all without access", () => {
    expect(stillVisible(queue, null)).toEqual([]);
  });

  it("gets from nextCelebrations what it needs to find each one", () => {
    const before = numbers([seller("1", [false, false], "Ana")], [false, false]);
    const { memory } = nextCelebrations(null, before);
    const after = numbers([seller("1", goals, "Ana")], goals);
    expect(nextCelebrations(memory, after).celebrations).toEqual([ana, company]);
  });
});
