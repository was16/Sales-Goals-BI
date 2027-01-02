import type { TvOrder } from "@/server/tv/schema";

export const TV_ORDERS = ["goal", "net", "sales"] as const satisfies TvOrder[];
