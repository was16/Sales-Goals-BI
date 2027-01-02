import type { Problem } from "@/lib/form-state";
import { tell } from "@/server/form";

/** What a form shows, in English, for what a service refuses. */
export const inEnglish = (problem: Problem | undefined) => problem && tell(problem, "en");
