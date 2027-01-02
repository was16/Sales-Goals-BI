import type { ReactNode } from "react";
import type { Language } from "@/lib/language";

export type Texts<Shape> = Record<Language, Shape>;

/** The same shape with any text, because Typescript takes a function of fixed sentences literally. */
type Widen<T> = [T] extends [string]
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : [T] extends [readonly unknown[]]
      ? { [Key in keyof T]: Widen<T[Key]> }
      : [T] extends [ReactNode]
        ? ReactNode
        : { [Key in keyof T]: Widen<T[Key]> };

/** Typescript refuses a text that is missing, or too many, in either language. */
export function defineTexts<Shape>(texts: {
  en: Shape;
  "pt-BR": NoInfer<Widen<Shape>>;
}): Texts<Widen<Shape>> {
  return texts as Texts<Widen<Shape>>;
}

/** One has its own form; everything else, zero included, is plural. */
export const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
