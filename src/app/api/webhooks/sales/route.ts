import { handleSaleWebhook } from "@/server/webhooks/handler";

export function POST(request: Request) {
  return handleSaleWebhook(request);
}
