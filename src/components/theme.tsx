"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { useTexts } from "@/components/language";
import {
  DARK_QUERY,
  THEME_CHOICES,
  THEME_KEY,
  themeChoice,
  themeOf,
  type ThemeChoice,
} from "@/lib/theme";
import { commonTexts } from "@/texts/common";

/** Read once, and then kept here, because the browser can refuse to save it. */
let current: ThemeChoice | undefined;
const listeners = new Set<() => void>();

function readChoice() {
  try {
    return themeChoice(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

function getChoice() {
  current ??= readChoice();
  return current;
}

function setChoice(choice: ThemeChoice) {
  current = choice;
  listeners.forEach((listener) => listener());
}

function saveChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // The choice lasts until the page is reloaded.
  }
  setChoice(choice);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function applyTheme() {
  const theme = themeOf(getChoice(), matchMedia(DARK_QUERY).matches);
  document.documentElement.setAttribute("data-theme", theme);
}

/** Keeps the theme right after THEME_SCRIPT set it. Once, in the root layout. */
export function ThemeSync() {
  useLayoutEffect(() => {
    // In development, React removes the attribute when it mounts the page again.
    applyTheme();

    function onStorage({ key }: StorageEvent) {
      // Null when another tab clears everything.
      if (key === THEME_KEY || key === null) setChoice(readChoice());
    }

    const system = matchMedia(DARK_QUERY);
    const unsubscribe = subscribe(applyTheme);
    window.addEventListener("storage", onStorage);
    system.addEventListener("change", applyTheme);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", onStorage);
      system.removeEventListener("change", applyTheme);
    };
  }, []);
  return null;
}

const ICONS = { light: Sun, dark: Moon, system: Monitor };

export function ThemeControl() {
  const t = useTexts(commonTexts);
  // The server does not know the choice, so nothing is pressed until the browser answers.
  const selected = useSyncExternalStore(subscribe, getChoice, () => null);
  return (
    <div role="group" aria-label={t.theme} className="flex gap-0.5 rounded-lg bg-muted p-0.5">
      {THEME_CHOICES.map((choice) => {
        const Icon = ICONS[choice];
        return (
          <button
            key={choice}
            type="button"
            aria-label={t.themes[choice]}
            aria-pressed={selected === choice}
            onClick={() => saveChoice(choice)}
            className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-border-strong aria-pressed:ring-inset"
          >
            <Icon aria-hidden className="size-4" />
          </button>
        );
      })}
    </div>
  );
}
