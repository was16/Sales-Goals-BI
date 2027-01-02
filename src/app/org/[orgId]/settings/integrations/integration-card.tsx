import { Check, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { getTexts } from "@/server/language";
import { integrationsTexts } from "@/texts/integrations";

export async function IntegrationCard({
  name,
  icon: Icon,
  description,
  isActive,
  fact,
  children,
}: {
  name: string;
  icon: LucideIcon;
  /** One sentence. */
  description: string;
  isActive: boolean;
  /** Why it is active or not, in a few words. */
  fact: string;
  /** The button that opens everything about it. */
  children: ReactNode;
}) {
  const texts = await getTexts(integrationsTexts);
  return (
    <Card>
      <CardContent className="flex flex-1 flex-col items-start gap-3">
        <div className="flex w-full items-start justify-between gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-tint text-link ring-1 ring-tint-border ring-inset">
            <Icon aria-hidden className="size-5" />
          </span>
          {isActive ? (
            <Badge variant="outline" className="border-tint-border bg-tint text-link">
              <Check aria-hidden />
              {texts.isActive}
            </Badge>
          ) : (
            <Badge variant="secondary">{texts.isNotConnected}</Badge>
          )}
        </div>
        <div className="grid gap-1">
          <CardTitle>
            <h2>{name}</h2>
          </CardTitle>
          <p>{description}</p>
        </div>
        <p className="text-muted-foreground">{fact}</p>
        <div className="mt-auto">{children}</div>
      </CardContent>
    </Card>
  );
}
