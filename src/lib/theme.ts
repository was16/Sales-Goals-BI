export const THEME_KEY = "theme";
export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

/** Whether the system prefers dark. */
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Anything unknown is "system". */
export function themeChoice(saved: string | null): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === saved) ?? "system";
}

export function themeOf(choice: ThemeChoice, prefersDark: boolean): "light" | "dark" {
  if (choice !== "system") return choice;
  return prefersDark ? "dark" : "light";
}

/** Runs in <head>, before the first paint. The same rules as above, which a test compares. */
export const THEME_SCRIPT = `(function () {
  var saved = null;
  try { saved = localStorage.getItem("${THEME_KEY}"); } catch (error) {}
  var isDark = saved === "dark" || (saved !== "light" && matchMedia("${DARK_QUERY}").matches);
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
})()`;
