import type { Metadata } from "next";
import { Tv, Webhook } from "lucide-react";
import { getIntegrationCards } from "@/server/integrations/service";
import { getFormat, getTexts } from "@/server/language";
import { integrationsTexts } from "@/texts/integrations";
import { IntegrationCard } from "./integration-card";
import { TvDialog } from "./tv-dialog";
import { WebhookDialog } from "./webhook-dialog";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(integrationsTexts)).title };
}

export default async function IntegrationsPage({
  params,
}: PageProps<"/org/[orgId]/settings/integrations">) {
  const { orgId } = await params;
  const { webhook, tv } = await getIntegrationCards(orgId);
  const [texts, format] = await Promise.all([getTexts(integrationsTexts), getFormat()]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
      {webhook && (
        <IntegrationCard
          name={texts.webhook}
          icon={Webhook}
          description={texts.webhookDescription}
          isActive={webhook.isActive}
          fact={
            webhook.activeTokens > 0
              ? texts.activeTokens(webhook.activeTokens, format.count(webhook.activeTokens))
              : texts.noActiveTokens
          }
        >
          <WebhookDialog
            name={texts.webhook}
            organizationId={orgId}
            currency={webhook.currency}
            webhookUrl={webhook.webhookUrl}
            tokens={webhook.tokens}
            sellers={webhook.sellers}
            product={webhook.product}
          />
        </IntegrationCard>
      )}
      <IntegrationCard
        name={texts.tv}
        icon={Tv}
        description={texts.tvDescription}
        isActive={tv.isActive}
        fact={
          tv.linkCreatedOn === null
            ? texts.hasNoLink
            : texts.hasLinkFrom(format.day(tv.linkCreatedOn))
        }
      >
        <TvDialog
          name={texts.tv}
          organizationId={orgId}
          linkCreatedOn={tv.linkCreatedOn}
          showRanking={tv.showRanking}
          showCompany={tv.showCompany}
          showAmounts={tv.showAmounts}
          order={tv.order}
        />
      </IntegrationCard>
    </div>
  );
}
