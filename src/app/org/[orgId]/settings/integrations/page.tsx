import type { Metadata } from "next";
import { Tv, Webhook } from "lucide-react";
import { getIntegrationCards } from "@/server/integrations/service";
import { IntegrationCard } from "./integration-card";
import { TvDialog } from "./tv-dialog";
import { WebhookDialog } from "./webhook-dialog";

export const metadata: Metadata = { title: "Integrations" };

export default async function IntegrationsPage({
  params,
}: PageProps<"/org/[orgId]/settings/integrations">) {
  const { orgId } = await params;
  const { webhook, tv } = await getIntegrationCards(orgId);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
      {webhook && (
        <IntegrationCard
          name="Sales webhook"
          icon={Webhook}
          description="Another system sends each sale here as it happens."
          isActive={webhook.isActive}
          fact={webhook.fact}
        >
          <WebhookDialog
            name="Sales webhook"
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
        name="TV mode"
        icon={Tv}
        description="A full-screen page for the TV of the sales room, opened with a secret link and without an account."
        isActive={tv.isActive}
        fact={tv.fact}
      >
        <TvDialog
          name="TV mode"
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
