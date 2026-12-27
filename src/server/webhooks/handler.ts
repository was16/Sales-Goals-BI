import "server-only";
import type { z } from "zod";
import { UNEXPECTED_ERROR } from "@/server/form";
import { payloadErrors, webhookSaleSchema, type FieldErrors } from "./schema";
import { recordWebhookSale } from "./service";

const MAX_BODY_BYTES = 10 * 1024;

/** Answers POST /api/webhooks/sales. */
export async function handleSaleWebhook(request: Request): Promise<Response> {
  try {
    const token = readToken(request.headers.get("authorization"));
    if (!token) return unauthorized();

    const body = await readBody(request);
    if (!body) return Response.json({ error: "The body is larger than 10 KB." }, { status: 413 });

    const payload = parsePayload(body);
    // Also for an invalid payload, because a bad token comes first.
    const result = await recordWebhookSale(token, payload.sale);

    switch (result.status) {
      case "recorded":
      case "duplicate": {
        const { status, number, day } = result;
        const duplicate = status === "duplicate";
        return Response.json({ number, day, duplicate }, { status: duplicate ? 200 : 201 });
      }
      case "unauthorized":
        return unauthorized();
      case "conflict":
        return Response.json(
          { error: "This external_id was already used for a different sale." },
          { status: 409 },
        );
      case "invalid":
        return Response.json(
          { error: "Invalid payload.", fields: payload.sale ? result.fields : payload.fields },
          { status: 422 },
        );
    }
  } catch (error) {
    logError(error);
    return Response.json({ error: UNEXPECTED_ERROR }, { status: 500 });
  }
}

function unauthorized() {
  return Response.json(
    { error: "Invalid or revoked token." },
    { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
  );
}

/** The token of the header, or undefined if it is missing or in another format. */
function readToken(header: string | null) {
  const credentials = header?.match(/^bearer +(\S+)$/i)?.[1];
  return credentials?.match(/^sgb_[A-Za-z0-9_-]{43}$/)?.[0];
}

/** The body, or null as soon as it passes the limit. Content-Length can be missing or false. */
async function readBody(request: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

type Payload =
  | { sale: z.infer<typeof webhookSaleSchema> }
  | { sale: null; /** Undefined if the body is not a JSON object. */ fields?: FieldErrors };

function parsePayload(body: Uint8Array): Payload {
  let json: unknown;
  try {
    // Fatal, because replacing invalid bytes could make two different ids equal.
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return { sale: null };
  }
  const result = webhookSaleSchema.safeParse(json);
  return result.success ? { sale: result.data } : { sale: null, fields: payloadErrors(result.error) };
}

/** Leaves out the details of a database error, because they can have values of the payload. */
function logError(error: unknown) {
  const { name, code, message } = error as { name?: string; code?: string; message?: string };
  console.error("The sales webhook failed.", { name, code, message });
}
