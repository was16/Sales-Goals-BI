"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FormMessage, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";
import {
  amountFromPercent,
  compareGoals,
  parseGoal,
  parsePercent,
  percentFromAmount,
} from "@/lib/goal-shares";
import type { Currency } from "@/lib/money";
import { submitWith } from "@/lib/submit-with";
import { useLeaveWarning } from "@/lib/use-leave-warning";
import { saveGoalsAction } from "@/server/goals/actions";
import { GoalsTotal, totalText, type Goals } from "./goals-card";

/** Long enough for a screen reader not to read the total after each key. */
const STATUS_DELAY = 500;

type Line = {
  /** Null for the company. */
  sellerId: string | null;
  name: string;
  /** What was saved when the editing started. */
  before: string;
  amount: string;
  percent: string;
  /** The field that was typed last. The other one follows it. */
  typed: "amount" | "percent";
};

const toText = (amount: number | null) => amount?.toFixed(2) ?? "";

/** Null for no goal, and for an invalid text. */
const centsOf = (amount: string) => parseGoal(amount).cents ?? null;

function percentOf(amount: string, companyCents: number | null) {
  const cents = centsOf(amount);
  if (cents === null || companyCents === null) return "";
  return percentFromAmount(cents, companyCents).toFixed(2);
}

function copyGoals({ companyAmount, sellers }: Goals): { company: Line; sellers: Line[] } {
  const company = toText(companyAmount);
  const line = (sellerId: string | null, name: string, amount: string): Line => ({
    sellerId,
    name,
    before: amount,
    amount,
    percent: percentOf(amount, centsOf(company)),
    typed: "amount",
  });
  return {
    company: line(null, "the company", company),
    sellers: sellers.map(({ id, name, amount }) => line(id, name, toText(amount))),
  };
}

const amountError = ({ amount }: Line) => parseGoal(amount).error;
const percentError = ({ typed, percent }: Line) =>
  typed === "percent" ? parsePercent(percent).error : undefined;

const hasError = (line: Line) => Boolean(amountError(line) ?? percentError(line));
const hasChanged = (line: Line) => hasError(line) || centsOf(line.before) !== centsOf(line.amount);

const toErrors = (error: string | undefined) => (error ? [error] : undefined);

export function GoalsEditor({
  organizationId,
  month,
  currency,
  goals,
  onCancel,
  onSaved,
}: {
  organizationId: string;
  month: string;
  currency: Currency;
  goals: Goals;
  onCancel: () => void;
  /** With the message of the action. */
  onSaved: (message: string) => void;
}) {
  // Copied only once. After a refusal, the page has what someone else changed meanwhile, and
  // comparing with that would undo it.
  const [{ company, sellers }, setLines] = useState(() => copyGoals(goals));
  const [state, action, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await saveGoalsAction(previous, formData);
      if (result.success) onSaved(result.success);
      return result;
    },
    {},
  );

  const lines = [company, ...sellers];
  const isChanged = lines.some(hasChanged);
  const isInvalid = lines.some(hasError);
  useLeaveWarning(isChanged);

  const companyCents = centsOf(company.amount);
  const { totalCents, missingCents, aboveCents } = compareGoals(
    companyCents,
    sellers.map(({ amount }) => centsOf(amount)),
  );
  const total = {
    companyAmount: companyCents === null ? null : companyCents / 100,
    sellerCount: sellers.length,
    total: totalCents / 100,
    missing: missingCents / 100,
    above: aboveCents / 100,
    currency,
  };

  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus();
  }, []);

  /** The amounts stay, because they are what is saved. */
  function typeCompany(amount: string) {
    setLines({
      company: { ...company, amount },
      sellers: sellers.map((line) => ({
        ...line,
        percent: percentOf(line.amount, centsOf(amount)),
        typed: "amount",
      })),
    });
  }

  function change(seller: Line, changes: Partial<Line>) {
    setLines({
      company,
      sellers: sellers.map((line) =>
        line.sellerId === seller.sellerId ? { ...line, ...changes } : line,
      ),
    });
  }

  const typeAmount = (seller: Line, amount: string) =>
    change(seller, { amount, percent: percentOf(amount, companyCents), typed: "amount" });

  function typePercent(seller: Line, text: string) {
    const { percent, error } = parsePercent(text);
    const typed = { percent: text, typed: "percent" } as const;
    // An invalid percentage leaves the amount alone.
    if (error !== undefined || companyCents === null) return change(seller, typed);
    const amount = percent === null ? "" : toText(amountFromPercent(percent, companyCents) / 100);
    change(seller, { ...typed, amount });
  }

  const field = {
    type: "text",
    inputMode: "decimal",
    autoComplete: "off",
    required: false,
    // Not disabled, which would lose the focus. What is typed now would not be in the answer.
    readOnly: pending,
  } as const;

  return (
    <form ref={form} onSubmit={submitWith(action)} className="grid gap-5">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="month" value={month} />
      <input
        type="hidden"
        name="goals"
        value={JSON.stringify(
          lines.map(({ sellerId, before, amount }) => ({ sellerId, before, after: amount })),
        )}
      />
      <div className="sm:max-w-xs">
        <TextField
          {...field}
          label="Company goal"
          value={company.amount}
          onChange={(event) => typeCompany(event.target.value)}
          errors={toErrors(amountError(company))}
        />
      </div>
      <GoalsTotal {...total} isHidden />
      <Status text={totalText(total)} />
      {sellers.length === 0 ? (
        <p className="text-muted-foreground">No sellers have joined yet.</p>
      ) : (
        <ul aria-label="Goals of the sellers" className="divide-y border-t">
          {sellers.map((line) => (
            <li
              key={line.sellerId}
              className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 py-3 last:pb-0 sm:grid-cols-[minmax(0,1fr)_8rem_13rem]"
            >
              <p className="col-span-2 font-medium wrap-anywhere sm:col-span-1 sm:pt-7.5">
                {line.name}
              </p>
              <TextField
                {...field}
                label="Share (%)"
                aria-label={`Share of ${line.name}, in percent`}
                value={line.percent}
                disabled={companyCents === null}
                onChange={(event) => typePercent(line, event.target.value)}
                errors={toErrors(percentError(line))}
              />
              <TextField
                {...field}
                label="Goal"
                aria-label={`Goal of ${line.name}`}
                value={line.amount}
                onChange={(event) => typeAmount(line, event.target.value)}
                errors={toErrors(amountError(line))}
              />
            </li>
          ))}
        </ul>
      )}
      <FormMessage>{pending ? undefined : state.message}</FormMessage>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || isInvalid || missingCents > 0 || !isChanged}>
          Save goals
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** For screen readers, some time after the last key. The page shows the same at once. */
function Status({ text }: { text: string }) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(text), STATUS_DELAY);
    return () => window.clearTimeout(timer);
  }, [text]);
  return (
    <p role="status" className="sr-only">
      {settled}
    </p>
  );
}
