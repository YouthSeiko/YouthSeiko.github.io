// Webhook Stripe : vérifie la signature, journalise l'événement puis met à jour
// la commande et le stock. C'est la source de vérité, jamais le retour navigateur.
import {
  reply,
  rpc,
  RpcError,
  serviceKey,
} from "../_shared/shop.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOLERANCE_SECONDS = 300;

type StripeEvent = {
  id?: string;
  type?: string;
  livemode?: boolean;
  data?: { object?: Record<string, unknown> };
};

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const bytes = new Uint8Array(32);
  for (let index = 0; index < 32; index += 1) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a[index] ^ b[index];
  }
  return diff === 0;
}

async function verifySignature(
  payload: string,
  header: string,
  secret: string,
): Promise<boolean> {
  const parts = header.split(",");
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || signatures.length === 0) return false;

  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return false;
  if (Math.abs(Date.now() / 1000 - seconds) > TOLERANCE_SECONDS) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${timestamp}.${payload}`),
    ),
  );

  for (const signature of signatures) {
    const bytes = hexToBytes(signature);
    if (bytes && constantTimeEqual(digest, bytes)) return true;
  }
  return false;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function orderIdFrom(session: Record<string, unknown>): string | null {
  const metadata = asRecord(session.metadata);
  const candidate = String(
    session.client_reference_id ?? metadata.order_id ?? "",
  );
  return UUID.test(candidate) ? candidate : null;
}

function addressFrom(session: Record<string, unknown>): Record<string, unknown> | null {
  const collected = asRecord(session.collected_information);
  const raw = asRecord(
    collected.shipping_details ??
      session.collected_shipping_details ??
      session.shipping_details ??
      null,
  );
  if (Object.keys(raw).length === 0) return null;

  const address = asRecord(raw.address);
  return {
    name: raw.name ?? null,
    line1: address.line1 ?? null,
    line2: address.line2 ?? null,
    postal_code: address.postal_code ?? null,
    city: address.city ?? null,
    state: address.state ?? null,
    country: address.country ?? null,
    phone: raw.phone ?? null,
  };
}

function emailFrom(session: Record<string, unknown>): string {
  const details = asRecord(session.customer_details);
  return String(details.email ?? session.customer_email ?? "");
}

async function finish(eventId: string, error: string | null): Promise<void> {
  try {
    await rpc("shop_finish_stripe_event", {
      p_id: eventId,
      p_error: error,
    });
  } catch {
    // Le prochain retry Stripe réessaiera l'événement.
  }
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return reply(405, { error: "method" }, { "Content-Type": "application/json" });
  }

  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  if (!secret) return reply(503, { error: "unavailable" }, { "Content-Type": "application/json" });

  const signature = request.headers.get("stripe-signature") ?? "";
  const payload = await request.text();

  if (!signature || payload.length > 2_000_000) {
    return reply(400, { error: "invalid_payload" }, { "Content-Type": "application/json" });
  }

  if (!(await verifySignature(payload, signature, secret))) {
    return reply(400, { error: "invalid_signature" }, { "Content-Type": "application/json" });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return reply(400, { error: "invalid_json" }, { "Content-Type": "application/json" });
  }

  const eventId = String(event.id ?? "");
  const eventType = String(event.type ?? "");
  if (!eventId.startsWith("evt_") || !eventType) {
    return reply(400, { error: "invalid_event" }, { "Content-Type": "application/json" });
  }

  // Refuse un événement du mauvais mode (test vs live) si la variable est définie.
  const expectedMode = Deno.env.get("STRIPE_EXPECT_LIVEMODE");
  if (expectedMode === "true" || expectedMode === "false") {
    const expected = expectedMode === "true";
    if (Boolean(event.livemode) !== expected) {
      return reply(200, { received: true, ignored: "livemode" }, { "Content-Type": "application/json" });
    }
  }

  const adminKey = serviceKey();
  if (!adminKey) {
    return reply(503, { error: "unavailable" }, { "Content-Type": "application/json" });
  }

  let isNew = false;
  try {
    isNew = await rpc<boolean>("shop_register_stripe_event", {
      p_id: eventId,
      p_type: eventType,
    });
  } catch {
    return reply(500, { error: "journal_unavailable" }, { "Content-Type": "application/json" });
  }

  if (!isNew) {
    return reply(200, { received: true, duplicate: true }, { "Content-Type": "application/json" });
  }

  const object = asRecord(event.data?.object);

  try {
    switch (eventType) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        if (object.payment_status !== "paid") {
          // Paiement différé : Stripe renverra async_payment_succeeded.
          await finish(eventId, null);
          break;
        }
        const orderId = orderIdFrom(object);
        if (!orderId) {
          await finish(eventId, "order_id_missing");
          break;
        }
        await rpc("shop_confirm_order", {
          p_order_id: orderId,
          p_session_id: String(object.id ?? ""),
          p_payment_intent: String(object.payment_intent ?? ""),
          p_email: emailFrom(object),
          p_address: addressFrom(object),
        });
        await finish(eventId, null);
        break;
      }

      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const orderId = orderIdFrom(object);
        if (orderId) {
          await rpc("shop_expire_order", { p_order_id: orderId });
        }
        await finish(eventId, null);
        break;
      }

      case "charge.refunded": {
        // Un remboursement partiel ne doit pas libérer tout le stock.
        if (object.refunded === true && typeof object.payment_intent === "string") {
          await rpc("shop_refund_by_payment_intent", {
            p_payment_intent: object.payment_intent,
          });
        }
        await finish(eventId, null);
        break;
      }

      case "payment_intent.payment_failed": {
        // La session reste ouverte : le client peut réessayer.
        await finish(eventId, null);
        break;
      }

      default:
        await finish(eventId, null);
    }

    return reply(200, { received: true }, { "Content-Type": "application/json" });
  } catch (error) {
    const message = error instanceof RpcError
      ? error.message
      : error instanceof Error
      ? error.name
      : "unknown";
    await finish(eventId, message);
    console.error("stripe_webhook_failed", eventType, message);
    return reply(500, { error: "processing_failed" }, { "Content-Type": "application/json" });
  }
});
