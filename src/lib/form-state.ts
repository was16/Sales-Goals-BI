import type { Message } from "@/texts/messages";

/** What a form's server action returns to `useActionState`. */
export type FormState = {
  /** Messages by field name. */
  errors?: Record<string, string[] | undefined>;
  /** Message about the form as a whole. */
  message?: string;
  /** What the action did, when the page itself may not show it. */
  success?: string;
  /** Submitted values, so that React's form reset does not lose them. Never includes passwords. */
  values?: Record<string, string>;
};

/** With the number of the recorded sale. */
export type RecordSaleState = FormState & { number?: number };

/** With the number of the sale that was found. */
export type FindSaleState = FormState & { number?: number };

/**
 * What went wrong, still to be said in the language of the person. A form does not accept it, so an
 * action that forgets to translate does not compile.
 */
export type Untold<Sentence extends Message = Message> = { sentence: Sentence };

/** One message about the form as a whole, or messages by field name. */
export type Problem = { message?: Untold; errors?: Record<string, Untold[]> };
