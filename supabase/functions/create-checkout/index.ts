// Crée une session Stripe Checkout. Les prix et le stock viennent de Postgres,
// jamais du navigateur. Appelée sans JWT (les invités peuvent commander), mais
// un jeton Supabase valide rattache la commande au compte joueur.
import {
  corsHeaders,
  reply,
  restPatch,
  rpc,
  RpcError,
  serviceKey,
} from "../_shared/shop.ts";

const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://youthseiko.github.io")
  .replace(/\/+$/, "");
const STRIPE_API = "https://api.stripe.com/v1/checkout/sessions";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const LOCALES = new Set(["fr", "en", "ja"]);
const COUNTRIES = ["FR", "BE", "LU", "NL", "DE", "ES", "IT", "PT", "CH"];

type CartLine = { variant_id: string; qty: number };
type OrderItem = {
  name: string;
  variant_label: string;
  unit_price_cents: number;
  qty: number;
};
type PlacedOrder = {
  order_id: string;
  number: string;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  preorder: boolean;
  items: OrderItem[];
};

function readCart(payload: unknown): CartLine[] | null {
  if (!payload || typeof payload !== "object") return null;
  const items = (payload as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length < 1 || items.length > 20) return null;

  const lines: CartLine[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") return null;
    const variantId = String((raw as { variantId?: unknown }).variantId ?? "");
    const qty = Number((raw as { qty?: unknown }).qty);
    if (!UUID.test(variantId)) return null;
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) return null;
    lines.push({ variant_id: variantId, qty });
  }
  return lines;
}

function readEmail(payload: unknown): string | null {
  const email = String((payload as { email?: unknown })?.email ?? "").trim();
  if (email.length < 5 || email.length > 254 || !EMAIL.test(email)) return null;
  return email.toLowerCase();
}

function readLocale(payload: unknown): string {
  const locale = String((payload as { locale?: unknown })?.locale ?? "fr");
  return LOCALES.has(locale) ? locale : "fr";
}

async function optionalUserId(request: Request): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;

  const key = serviceKey();
  const base = Deno.env.get("SUPABASE_URL");
  if (!key || !base) throw new Error("supabase_unavailable");

  const response = await fetch(`${base}/auth/v1/user`, {
    headers: { apikey: key, Authorization: header },
    signal: AbortSignal.timeout(15000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error("invalid_token");
  }
  if (!response.ok) throw new Error("auth_unavailable");

  const user = await response.json() as { id?: string };
  return typeof user.id === "string" ? user.id : null;
}

function buildSession(
  order: PlacedOrder,
  email: string,
  locale: string,
): URLSearchParams {
  const params = new URLSearchParams();

  params.set("mode", "payment");
  params.set("client_reference_id", order.order_id);
  params.set("customer_email", email);
  params.set("locale", locale);
  params.set(
    "success_url",
    `${SITE_URL}/fr/boutique/merci.html?session_id={CHECKOUT_SESSION_ID}`,
  );
  params.set("cancel_url", `${SITE_URL}/fr/boutique/panier.html`);
  params.set("expires_at", String(Math.floor(Date.now() / 1000) + 1860));
  params.set("phone_number_collection[enabled]", "true");
  params.set("metadata[order_id]", order.order_id);
  params.set("metadata[order_number]", order.number);
  params.set("payment_intent_data[metadata][order_id]", order.order_id);

  COUNTRIES.forEach((country, index) => {
    params.set(`shipping_address_collection[allowed_countries][${index}]`, country);
  });

  order.items.forEach((item, index) => {
    const label = item.variant_label
      ? `${item.name} — ${item.variant_label}`
      : item.name;
    params.set(`line_items[${index}][price_data][currency]`, "eur");
    params.set(
      `line_items[${index}][price_data][unit_amount]`,
      String(item.unit_price_cents),
    );
    params.set(
      `line_items[${index}][price_data][product_data][name]`,
      label.slice(0, 120),
    );
    params.set(`line_items[${index}][quantity]`, String(item.qty));
  });

  if (order.shipping_cents > 0) {
    const index = order.items.length;
    params.set(`line_items[${index}][price_data][currency]`, "eur");
    params.set(
      `line_items[${index}][price_data][unit_amount]`,
      String(order.shipping_cents),
    );
    params.set(
      `line_items[${index}][price_data][product_data][name]`,
      "Livraison suivie",
    );
    params.set(`line_items[${index}][quantity]`, "1");
  }

  return params;
}

function stripeErrorStatus(message: string): { status: number; code: string } {
  if (
    message.includes("insufficient_stock") ||
    message.includes("variant_unavailable")
  ) {
    return { status: 409, code: "stock" };
  }
  if (message.startsWith("invalid_")) {
    return { status: 400, code: "invalid_cart" };
  }
  return { status: 503, code: "unavailable" };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";
  const headers = corsHeaders(origin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") {
    return reply(405, { error: "method" }, headers);
  }

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  if (!stripeKey) return reply(503, { error: "unavailable" }, headers);

  try {
    const rawBody = await request.text();
    if (rawBody.length > 20000) {
      return reply(413, { error: "too_large" }, headers);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return reply(400, { error: "invalid_json" }, headers);
    }

    const lines = readCart(payload);
    if (!lines) return reply(400, { error: "invalid_cart" }, headers);

    const email = readEmail(payload);
    if (!email) return reply(400, { error: "invalid_email" }, headers);

    const locale = readLocale(payload);

    // Un jeton présent mais invalide ne doit pas créer de commande anonyme silencieuse.
    const userId = await optionalUserId(request);

    // Libère les paniers abandonnés avant d'en créer un nouveau.
    try {
      await rpc("shop_expire_reservations", {});
    } catch {
      // Un balayage en échec ne bloque pas la vente ; la réservation expirera plus tard.
    }

    let order: PlacedOrder;
    try {
      order = await rpc<PlacedOrder>("shop_place_order", {
        p_user_id: userId,
        p_email: email,
        p_locale: locale,
        p_items: lines,
      });
    } catch (error) {
      if (error instanceof RpcError) {
        const mapped = stripeErrorStatus(error.message);
        return reply(mapped.status, { error: mapped.code }, headers);
      }
      throw error;
    }

    const sessionResponse = await fetch(STRIPE_API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `shop-${order.order_id}`,
      },
      body: buildSession(order, email, locale).toString(),
      signal: AbortSignal.timeout(20000),
    });

    if (!sessionResponse.ok) {
      await sessionResponse.text();
      try {
        await rpc("shop_expire_order", { p_order_id: order.order_id });
      } catch {
        // La réservation sera balayée plus tard.
      }
      console.error("stripe_session_failed", sessionResponse.status);
      return reply(502, { error: "payment_unavailable" }, headers);
    }

    const session = await sessionResponse.json() as { id?: string; url?: string };
    if (!session.id || !session.url) {
      return reply(502, { error: "payment_unavailable" }, headers);
    }

    try {
      await restPatch(`shop_orders?id=eq.${order.order_id}`, {
        stripe_session_id: session.id,
      });
    } catch {
      // Le webhook retrouvera la commande via client_reference_id et metadata.
      console.error("order_session_link_failed");
    }

    return reply(200, {
      url: session.url,
      orderNumber: order.number,
      totalCents: order.total_cents,
    }, headers);
  } catch (error) {
    if (error instanceof Error && error.message === "invalid_token") {
      return reply(401, { error: "unauthorized" }, headers);
    }
    console.error("create_checkout_failed", error instanceof Error ? error.name : "unknown");
    return reply(500, { error: "unavailable" }, headers);
  }
});
