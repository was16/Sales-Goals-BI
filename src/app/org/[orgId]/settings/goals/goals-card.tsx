"use client";

import { Check, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormat, useTexts } from "@/components/language";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { Format } from "@/lib/format";
import { percentFromAmount } from "@/lib/goal-shares";
import { toCents, type Currency } from "@/lib/money";
import { cn } from "@/lib/utils";
import { commonTexts } from "@/texts/common";
import { goalsTexts } from "@/texts/goals";
import { GoalsEditor } from "./goals-editor";

/** Amounts are null where there is no goal. */
export type Goals = {
  companyAmount: number | null;
  sellers: { id: string; name: string; amount: number | null; share: number | null }[];
  sellerTotal: number;
  missing: number;
  above: number;
};

/** The goals of one month, and the button that opens them for editing. */
export function GoalsCard({
  organizationId,
  month,
  currency,
  isEditable,
  goals,
  children,
}: {
  organizationId: string;
  month: string;
  currency: Currency;
  isEditable: boolean;
  goals: Goals;
  /** The title with the links to other months. It leaves while editing. */
  children: ReactNode;
}) {
  const texts = useTexts(goalsTexts);
  const format = useFormat();
  const [isEditing, setIsEditing] = useState(false);
  const [success, setSuccess] = useState("");
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    // The button that closed the editing is not there anymore.
    if (wasEditing.current && !isEditing) editButton.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);

  function close(message: string) {
    setIsEditing(false);
    setSuccess(message);
  }

  return (
    <Card>
      <CardHeader>
        {isEditing ? (
          <h2 className="text-xl font-medium first-letter:uppercase">{format.month(month)}</h2>
        ) : (
          children
        )}
      </CardHeader>
      <CardContent className="grid gap-5">
        {/* Always present, so that screen readers notice when its text changes. */}
        <p role="status" className="font-medium empty:hidden">
          {success}
        </p>
        {isEditing ? (
          <GoalsEditor
            organizationId={organizationId}
            month={month}
            currency={currency}
            goals={goals}
            onCancel={() => close("")}
            onSaved={close}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="grid gap-0.5">
                <p className="text-muted-foreground">{texts.companyGoal}</p>
                <p className="text-xl font-semibold">
                  {goals.companyAmount === null
                    ? texts.noCompanyGoal
                    : format.money(goals.companyAmount, currency)}
                </p>
              </div>
              {isEditable ? (
                <Button
                  ref={editButton}
                  type="button"
                  onClick={() => {
                    setSuccess("");
                    setIsEditing(true);
                  }}
                >
                  {texts.edit}
                </Button>
              ) : (
                <p className="text-muted-foreground">{texts.closed}</p>
              )}
            </div>
            <GoalsTotal
              companyAmount={goals.companyAmount}
              sellerCount={goals.sellers.length}
              total={goals.sellerTotal}
              missing={goals.missing}
              above={goals.above}
              currency={currency}
            />
            <SellerGoals sellers={goals.sellers} currency={currency} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

type Total = {
  companyAmount: number | null;
  sellerCount: number;
  total: number;
  missing: number;
  above: number;
  currency: Currency;
};

type GoalsTexts = (typeof goalsTexts)["en"];

/** How the sellers compare with the company, or null without one of the two. */
function comparison(
  { companyAmount, sellerCount, missing, above, currency }: Total,
  texts: GoalsTexts,
  format: Format,
) {
  if (companyAmount === null || sellerCount === 0) return null;
  if (missing > 0) return texts.missing(format.money(missing, currency));
  if (above > 0) return texts.above(format.money(above, currency));
  return texts.matches;
}

/** The same with the total, for screen readers. */
export function totalText(
  { companyAmount, sellerCount, missing, above, currency, ...props }: Total,
  texts: GoalsTexts,
  format: Format,
) {
  const total = format.money(props.total, currency);
  if (companyAmount === null || sellerCount === 0) return texts.totalIs(total);
  if (missing > 0) return texts.totalMisses(total, format.money(missing, currency));
  if (above > 0) return texts.totalIsAbove(total, format.money(above, currency));
  return texts.totalMatches(total);
}

export function GoalsTotal({ isHidden, ...props }: Total & { /** When another text says it. */ isHidden?: boolean }) {
  const { companyAmount, sellerCount, total, missing, currency } = props;
  const texts = useTexts(goalsTexts);
  const format = useFormat();
  const text = comparison(props, texts, format);
  const Icon = missing > 0 ? CircleAlert : Check;
  if (sellerCount === 0) return null;

  return (
    <div aria-hidden={isHidden} className="grid gap-1.5">
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="text-muted-foreground">{texts.total}</span>
        <span className="font-semibold">{format.money(total, currency)}</span>
      </p>
      {companyAmount !== null && (
        <ProgressBar percent={percentFromAmount(toCents(total), toCents(companyAmount))} />
      )}
      {text && (
        <p
          className={cn(
            "flex items-center gap-1.5 font-medium",
            missing > 0 ? "text-destructive" : "text-foreground",
          )}
        >
          <Icon aria-hidden className="size-4 shrink-0" />
          {text}
        </p>
      )}
    </div>
  );
}

function SellerGoals({ sellers, currency }: { sellers: Goals["sellers"]; currency: Currency }) {
  const texts = useTexts(goalsTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  if (sellers.length === 0) return <p className="text-muted-foreground">{common.noSellers}</p>;
  return (
    <ul aria-label={texts.goalsOfSellers} className="divide-y border-t">
      {sellers.map(({ id, name, amount, share }) => (
        <li
          key={id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 last:pb-0 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]"
        >
          <span className="font-medium wrap-anywhere">{name}</span>
          <span className="text-right font-semibold sm:order-last">
            {amount === null ? (
              <span className="font-normal text-muted-foreground">{common.noGoal}</span>
            ) : (
              format.money(amount, currency)
            )}
          </span>
          {share !== null && (
            <span className="col-span-2 grid gap-1 text-xs text-muted-foreground sm:col-span-1 sm:col-start-2">
              <span aria-hidden>{format.percent(share)}</span>
              <span className="sr-only">{texts.shareOfCompany(format.percent(share))}</span>
              <ProgressBar percent={share} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
