import type { Tv } from "@/server/tv/schema";

/** What the database answers, without amounts. */
export const tv: Tv = {
  organization: "Aurora",
  channel: "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10",
  ranking_order: "goal",
  amounts: false,
  currency: null,
  day: "2026-12-28",
  is_working_day: true,
  company: { sale_count: 3, month: { percent: 45, reached: false }, day: null },
  ranking: [
    {
      key: "k1",
      name: "Ana",
      position: 1,
      above_zero: true,
      sale_count: 3,
      month: { percent: 100, reached: true },
      day: { percent: 99.99, reached: false },
    },
  ],
};
