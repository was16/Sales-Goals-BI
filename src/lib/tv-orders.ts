import type { TvOrder } from "@/server/tv/schema";

export const TV_ORDERS: { value: TvOrder; label: string }[] = [
  { value: "goal", label: "% of goal" },
  { value: "net", label: "Net amount" },
  { value: "sales", label: "Number of sales" },
];
