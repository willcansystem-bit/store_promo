import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const orderId = /^ORD[A-Z0-9]{5,64}$/i;
const money = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  });
const providerOrder = z.object({
  id: z.string().regex(orderId),
  user_id: z.union([z.string(), z.number()]).transform(String),
  external_reference: z.string(),
  currency: z.literal("BRL"),
  status: z.string(),
  status_detail: z.string(),
  total_amount: money,
  total_paid_amount: money.optional(),
  last_updated_date: z.iso.datetime({ offset: true }),
  checkout_url: z.url().optional(),
});
export type MercadoPagoOrder = z.infer<typeof providerOrder>;

export function checkoutLink(raw?: string | null) {
  if (!raw) return null;
  const url = URL.parse(raw);
  return url?.origin === "https://www.mercadopago.com.br" &&
    !url.username &&
    !url.password &&
    url.pathname.startsWith("/checkout/")
    ? url.href
    : null;
}

export function providerOrderState(order: MercadoPagoOrder) {
  if (order.status === "processed" && order.status_detail === "accredited") {
    return order.total_paid_amount === order.total_amount ? "paid" : "review";
  }
  if (order.status === "refunded") return "refunded";
  if (order.status === "expired") return "expired";
  if (
    order.status === "canceled" ||
    order.status === "cancelled" ||
    (order.status === "failed" && order.status_detail === "max_attempts_exceeded")
  )
    return "canceled";
  if (order.status === "charged_back" || order.status_detail === "partially_refunded")
    return "review";
  return "pending";
}

export function signedOrderId(request: Request, secret: string) {
  const params = new URL(request.url).searchParams;
  const ids = params.getAll("data.id");
  const id = ids[0];
  const requestId = request.headers.get("x-request-id");
  const parts = Object.fromEntries(
    (request.headers.get("x-signature") ?? "").split(",").map((part) => part.trim().split("=")),
  );
  if (
    params.get("type") !== "order" ||
    ids.length !== 1 ||
    !id ||
    !orderId.test(id) ||
    !requestId ||
    !/^\d{1,16}$/.test(parts.ts ?? "") ||
    !/^[a-f0-9]{64}$/i.test(parts.v1 ?? "")
  ) {
    return null;
  }
  const expected = createHmac("sha256", secret)
    .update(`id:${id.toLowerCase()};request-id:${requestId};ts:${parts.ts};`)
    .digest();
  return timingSafeEqual(expected, Buffer.from(parts.v1!, "hex")) ? id : null;
}

export async function fetchMercadoPagoOrder(token: string, id: string) {
  if (!orderId.test(id)) throw new Error("Invalid provider order ID");
  return requestOrder(token, "/v1/orders/" + id);
}

export async function createMercadoPagoOrder(
  token: string,
  returnUrl: string,
  order: {
    id: string;
    item_name: string;
    quantity: number;
    unit_price_cents: number;
    items?: { item_name: string; quantity: number; unit_price_cents: number }[];
    total_cents: number;
  },
) {
  const amount = (cents: number) => (cents / 100).toFixed(2);
  return requestOrder(token, "/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Idempotency-Key": order.id },
    body: JSON.stringify({
      type: "online",
      processing_mode: "manual",
      capture_mode: "automatic_async",
      total_amount: amount(order.total_cents),
      external_reference: order.id,
      expiration_time: "P1D",
      items: (order.items ?? [order]).map(item => ({
        title: item.item_name,
        quantity: item.quantity,
        unit_price: amount(item.unit_price_cents),
      })),
      config: {
        online: {
          success_url: returnUrl,
          failure_url: returnUrl,
          pending_url: returnUrl,
          auto_return: "all",
        },
        payment_method: {
          not_allowed_types: ["ticket", "wallet", "account_money"],
          max_installments: 1,
        },
      },
    }),
  });
}

async function requestOrder(token: string, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", "Bearer " + token);
  headers.set("Accept", "application/json");
  const response = await fetch("https://api.mercadopago.com" + path, {
    ...init,
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error("Mercado Pago API HTTP " + response.status);
  return providerOrder.parse(await response.json());
}
