"use client";

import { Check, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { percentFromAmount } from "@/lib/goal-shares";
import { formatMoney, formatPercent, toCents, type Currency } from "@/lib/money";
import { formatMonth } from "@/lib/month";
import { cn } from "@/lib/utils";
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
        {isEditing ? <h2 className="text-xl font-medium">{formatMonth(month)}</h2> : children}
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
                <p className="text-muted-foreground">Company goal</p>
                <p className="text-xl font-semibold">
                  {goals.companyAmount === null
                    ? "No company goal"
                    : formatMoney(goals.companyAmount, currency)}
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
                  Edit goals
                </Button>
              ) : (
                <p className="text-muted-foreground">This month is closed.</p>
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

/** How the sellers compare with the company, or null without one of the two. */
function comparison({ companyAmount, sellerCount, missing, above, currency }: Total) {
  if (companyAmount === null || sellerCount === 0) return null;
  if (missing > 0) return `Missing ${formatMoney(missing, currency)}`;
  if (above > 0) return `${formatMoney(above, currency)} above the company goal`;
  return "The seller goals match the company goal";
}

/** In one sentence, for screen readers. */
export function totalText(total: Total) {
  const text = `Total of the sellers: ${formatMoney(total.total, total.currency)}.`;
  const compared = comparison(total);
  return compared ? `${text} ${compared}.` : text;
}

export function GoalsTotal({ isHidden, ...props }: Total & { /** When another text says it. */ isHidden?: boolean }) {
  const { companyAmount, sellerCount, total, missing, currency } = props;
  const text = comparison(props);
  const Icon = missing > 0 ? CircleAlert : Check;
  if (sellerCount === 0) return null;

  return (
    <div aria-hidden={isHidden} className="grid gap-1.5">
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="text-muted-foreground">Total of the sellers</span>
        <span className="font-semibold">{formatMoney(total, currency)}</span>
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
  if (sellers.length === 0) {
    return <p className="text-muted-foreground">No sellers have joined yet.</p>;
  }
  return (
    <ul aria-label="Goals of the sellers" className="divide-y border-t">
      {sellers.map(({ id, name, amount, share }) => (
        <li
          key={id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 last:pb-0 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]"
        >
          <span className="font-medium wrap-anywhere">{name}</span>
          <span className="text-right font-semibold sm:order-last">
            {amount === null ? (
              <span className="font-normal text-muted-foreground">No goal</span>
            ) : (
              formatMoney(amount, currency)
            )}
          </span>
          {share !== null && (
            <span className="col-span-2 grid gap-1 text-xs text-muted-foreground sm:col-span-1 sm:col-start-2">
              <span>
                {formatPercent(share)}
                <span className="sr-only"> of the company goal</span>
              </span>
              <ProgressBar percent={share} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
