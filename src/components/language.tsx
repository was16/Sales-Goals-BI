"use client";

import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import { createFormat } from "@/lib/format";
import type { Language } from "@/lib/language";
import type { Texts } from "@/lib/texts";

const LanguageContext = createContext<Language>("en");

/** For the client components under it. The ones at the top of a part of the app also set <html lang>. */
export function LanguageProvider({
  language,
  setsPage = false,
  children,
}: {
  language: Language;
  /** The root layout stays as it was when a link leads to another part of the app. */
  setsPage?: boolean;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    if (setsPage) document.documentElement.lang = language;
  }, [language, setsPage]);

  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export const useLanguage = () => useContext(LanguageContext);

/** The texts of an area, in the language of the page. */
export function useTexts<Shape>(texts: Texts<Shape>): Shape {
  return texts[useLanguage()];
}

/** How dates, numbers and amounts look in the language of the page. */
export const useFormat = () => createFormat(useLanguage());
