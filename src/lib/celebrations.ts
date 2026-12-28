type Period = "month" | "day";
type Goals = Record<Period, { reached: boolean } | null>;

/** The part of the numbers of TV mode that matters here. */
type Numbers = {
  /** "YYYY-MM-DD". */
  day: string;
  company: Goals | null;
  /** In the order of the ranking. */
  ranking: (Goals & { key: string; name: string })[] | null;
};

export type Celebration = {
  /** Of the seller. Null for the company. */
  key: string | null;
  /** Null for the company. */
  name: string | null;
  period: Period;
};

export type Memory = {
  day: string;
  /** The goals of the last answer, and whether each one was reached. */
  seen: ReadonlyMap<string, boolean>;
  /** The goals that were reached at any time in their period. */
  reached: ReadonlySet<string>;
};

const toMonth = (day: string) => day.slice(0, "YYYY-MM".length);

/** What `memory` still says about goals reached, on the day of the new numbers. */
function stillReached(memory: Memory | null, day: string) {
  if (!memory || toMonth(memory.day) !== toMonth(day)) return [];
  return [...memory.reached].filter((goal) => memory.day === day || goal.startsWith("month "));
}

/**
 * The goals that went from not reached to reached since the last answer. Each one appears once per
 * page and period, and the first answer of a day only fills the memory.
 * `numbers` is null when the access ended, which clears the memory.
 */
export function nextCelebrations(
  memory: Memory | null,
  numbers: Numbers | null,
): { memory: Memory | null; celebrations: Celebration[] } {
  if (!numbers) return { memory: null, celebrations: [] };

  const seen = new Map<string, boolean>();
  const reached = new Set(stillReached(memory, numbers.day));
  const celebrations: Celebration[] = [];
  const last = memory?.day === numbers.day ? memory.seen : null;

  const everyone = [
    ...(numbers.ranking ?? []),
    ...(numbers.company ? [{ ...numbers.company, key: null, name: null }] : []),
  ];
  for (const { key, name, ...goals } of everyone) {
    let isCelebrated = false;
    // The month first: together with it, the goal of the day is not celebrated.
    for (const period of ["month", "day"] as const) {
      const goal = goals[period];
      if (!goal) continue;
      const id = `${period} ${key ?? "company"}`;
      seen.set(id, goal.reached);
      if (!goal.reached) continue;
      if (last?.get(id) === false && !reached.has(id) && !isCelebrated) {
        celebrations.push({ key, name, period });
        isCelebrated = true;
      }
      reached.add(id);
    }
  }
  return { memory: { day: numbers.day, seen, reached }, celebrations };
}

/**
 * The celebrations that can still be shown with the last numbers. The ones of a seller or of a part
 * that is no longer there leave, and all of them when the access ended.
 */
export function stillVisible(celebrations: Celebration[], numbers: Numbers | null) {
  return celebrations.filter(({ key }) =>
    key === null
      ? numbers?.company
      : numbers?.ranking?.some((seller) => seller.key === key),
  );
}
