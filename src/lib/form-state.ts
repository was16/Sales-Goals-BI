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
