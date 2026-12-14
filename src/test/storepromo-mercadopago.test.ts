import { serveCheckout } from "../../supabase/functions/storepromo-checkout/handler";
import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { handleStorePromoCheckout } from "@/lib/storepromo-checkout.server";
import {
  checkoutLink,
  createMercadoPagoOrder,
  fetchMercadoPagoOrder,
  providerOrderState,
  signedOrderId,
} from "@/lib/storepromo-mercadopago.server";

const id = "ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9";
const reference = "1573b4cb-7203-41c5-b3f6-d672a1dc17f3";
const checkoutUrl = "https://www.mercadopago.com.br/checkout/v1/redirect?order_id=" + id;
const order = {
  id,
  user_id: "91827364",
  external_reference: reference,
  currency: "BRL",
  status: "created",
  status_detail: "created",
  total_amount: "39.80",
  total_paid_amount: "0",
  last_updated_date: "2026-12-07T10:00:00.000Z",
  checkout_url: checkoutUrl,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("abre o Checkout Pro com o valor do servidor e a chave idempotente do pedido", async () => {
  const fetcher = vi.fn<(url: string, request: RequestInit) => Promise<Response>>();
  fetcher.mockResolvedValue(Response.json(order));
  vi.stubGlobal("fetch", fetcher);
  const result = await createMercadoPagoOrder("test-token", "https://store.example/conta", {
    id: reference,
    item_name: "Café",
    quantity: 2,
    unit_price_cents: 1990,
    total_cents: 3980,
  });
  expect(result.total_amount).toBe(3980);
  expect(checkoutLink(result.checkout_url)).toBe(checkoutUrl);
  const [path, request] = fetcher.mock.calls[0] ?? [];
  expect(path).toBe("https://api.mercadopago.com/v1/orders");
  expect(new Headers(request?.headers).get("X-Idempotency-Key")).toBe(reference);
  expect(JSON.parse(String(request?.body))).toMatchObject({
    total_amount: "39.80",
    external_reference: reference,
    items: [{ title: "Café", quantity: 2, unit_price: "19.90" }],
    config: {
      online: { success_url: "https://store.example/conta" },
      payment_method: { not_allowed_types: ["ticket", "wallet", "account_money"] },
    },
  });
  expect(checkoutLink("https://www.mercadopago.com.br.example/checkout/v1/redirect")).toBeNull();
});

it("valida a assinatura do webhook para o ID exato da order", () => {
  const requestId = "5cca5dfd-2a8d-4e96-833d-474003d793d5";
  const ts = "1742505638683";
  const signature = createHmac("sha256", "webhook-test-secret")
    .update(`id:${id.toLowerCase()};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  const headers = { "x-request-id": requestId, "x-signature": `ts=${ts},v1=${signature}` };
  const base = "https://store.example/api/storepromo/mercadopago/webhook?type=order&data.id=";
  expect(signedOrderId(new Request(base + id, { headers }), "webhook-test-secret")).toBe(id);
  expect(
    signedOrderId(new Request(base + id + "1", { headers }), "webhook-test-secret"),
  ).toBeNull();
});

it("considera pago somente o valor integral creditado em reais", async () => {
  const remote = { ...order, status: "processed", status_detail: "accredited" };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ...remote, total_paid_amount: "39.79" }))
    .mockResolvedValueOnce(Response.json({ ...remote, total_paid_amount: "39.80" }))
    .mockResolvedValueOnce(Response.json({ ...remote, currency: "ARS" }));
  vi.stubGlobal("fetch", fetcher);
  expect(providerOrderState(await fetchMercadoPagoOrder("test-token", id))).toBe("review");
  expect(providerOrderState(await fetchMercadoPagoOrder("test-token", id))).toBe("paid");
  await expect(fetchMercadoPagoOrder("test-token", id)).rejects.toThrow();
});

it.each(["pickup", "legacy", "cart", "edge"])("autoriza a compra, reserva e confirma pelo webhook (%s)", async (mode) => {
  const edge = mode === "edge";
  const scheduled = edge || mode === "cart" ? "cart" : mode === "pickup";
  const pickup = { name: "Ana", date: "2099-04-20", time: "14:30" };
  const databaseKey = "sb_secret_simulated";
  const signingSecret = "local-webhook-signature";
  const storeId = "cbad715b-2520-4278-8463-ed0dc127dcbc";
  const buyerId = "156b5dac-210c-46e7-b8b3-45a7d2460dce";
  const productId = "f7db8737-fb2c-4a0f-af18-7af5b44e070b";
  vi.stubEnv("VITE_STOREPROMO_SUPABASE_URL", "https://store.supabase.example");
  vi.stubEnv("STOREPROMO_CHECKOUT_SUPABASE_KEY", databaseKey);
  vi.stubEnv("STOREPROMO_CHECKOUT_STORE_ID", storeId);
  vi.stubEnv("STOREPROMO_CHECKOUT_ORIGIN", "https://market.example");
  vi.stubEnv("STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN", "test-provider");
  vi.stubEnv("STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET", signingSecret);
  vi.stubEnv("STOREPROMO_MERCADO_PAGO_SELLER_ID", "91827364");
  const states: string[] = [];
  let hasProfile = false;
  const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const headers = new Headers(init?.headers);
    if (url.pathname === "/auth/v1/user") {
      expect(headers.get("Authorization")).toBe("Bearer buyer-session");
      return Response.json({ id: buyerId, aud: "authenticated" });
    }
    if (url.pathname.endsWith("/storepromo_buyer_profiles")) {
      expect(url.searchParams.get("user_id")).toBe("eq." + buyerId);
      return Response.json(hasProfile ? [{ user_id: buyerId }] : []);
    }
    if (url.pathname.endsWith("/storepromo_reserve_cart")) {
      expect(scheduled).toBe("cart");
      expect(JSON.parse(String(init?.body))).toMatchObject({ p_buyer: buyerId, p_pickup: pickup });
      const base = { payment_group: reference, checkout_url: null, created_at: new Date().toISOString() };
      return Response.json([
        { ...base, id: reference, item_name: "Café", quantity: 1, unit_price_cents: 1980, total_cents: 1980 },
        { ...base, id: productId, item_name: "Filtro", quantity: 2, unit_price_cents: 1000, total_cents: 2000 },
      ]);
    }
    if (url.pathname.endsWith(scheduled ? "/storepromo_reserve_pickup" : "/storepromo_reserve_checkout")) {
      expect(hasProfile).toBe(true);
      expect(headers.get("Authorization")).toBeNull();
      expect(headers.get("apikey")).toBe(databaseKey);
      expect(JSON.parse(String(init?.body))).toMatchObject({
        p_buyer: buyerId,
        p_product: productId,
        ...(scheduled ? { p_name: pickup.name, p_date: pickup.date, p_time: pickup.time } : {}),
      });
      return Response.json({
        id: reference,
        item_name: "Café",
        quantity: 2,
        unit_price_cents: 1990,
        total_cents: 3980,
        checkout_url: null,
        created_at: new Date().toISOString(),
      });
    }
    if (url.pathname === "/v1/orders" && init?.method === "POST") {
      if (edge) expect(JSON.parse(String(init.body)).config.online.success_url)
        .toBe("https://store.supabase.example/functions/v1/storepromo-checkout/retorno");
      expect(JSON.parse(String(init.body)).total_amount).toBe("39.80");
      if (scheduled === "cart") {
        expect(headers.get("X-Idempotency-Key")).toBe(reference);
        expect(JSON.parse(String(init.body)).items).toEqual([
          { title: "Café", quantity: 1, unit_price: "19.80" },
          { title: "Filtro", quantity: 2, unit_price: "10.00" },
        ]);
      }
      return Response.json(order);
    }
    if (url.pathname === "/v1/orders/" + id) {
      return Response.json({
        ...order,
        status: "processed",
        status_detail: "accredited",
        total_paid_amount: "39.80",
      });
    }
    if (url.pathname.endsWith("/storepromo_sync_checkout")) {
      states.push(JSON.parse(String(init?.body)).p_state);
      return Response.json(true);
    }
    throw new Error("Rota inesperada no teste: " + url.pathname);
  });
  vi.stubGlobal("fetch", mockFetch);
  const path = edge ? "/functions/v1/storepromo-checkout" : "/api/storepromo/checkout";
  const edgeSecrets: Record<string, string> = {
    SUPABASE_URL: "https://store.supabase.example",
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: databaseKey }),
    STOREPROMO_CHECKOUT_STORE_ID: storeId,
    STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN: "test-provider",
    STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET: signingSecret,
    STOREPROMO_MERCADO_PAGO_SELLER_ID: "91827364",
  };
  const dispatch = (request: Request, route: string) => edge
    ? serveCheckout(request, key => edgeSecrets[key])
    : handleStorePromoCheckout(request, route);
  const start = new Request("https://market.example" + path, {
    method: "POST",
    headers: { Authorization: "Bearer buyer-session", "Content-Type": "application/json" },
    body: JSON.stringify({
      storeId, productId, variantId: null, quantity: 2, total_cents: 1,
      ...(scheduled === "cart" ? {
        items: [
          { product: productId, variant: null, quantity: 1, method: "pickup" },
          { product: reference, variant: null, quantity: 2, method: "pickup" },
        ], pickup,
      } : scheduled ? { fulfillment: { method: "pickup", pickup } } : {}),
    }),
  });
  const incomplete = await dispatch(start.clone(), path);
  expect(incomplete.status).toBe(409);
  expect(await incomplete.json()).toMatchObject({ code: "buyer_profile_required" });
  expect(states).toEqual([]);
  hasProfile = true;
  const result = await dispatch(start, path);
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ url: checkoutUrl });
  expect(states).toEqual(["pending"]);

  const webhookPath = edge ? path + "/webhook" : "/api/storepromo/mercadopago/webhook";
  const webhookUrl = "https://market.example" + webhookPath + "?type=order&data.id=" + id;
  const ts = "1742505638683";
  const requestId = "webhook-request";
  const signature = createHmac("sha256", signingSecret)
    .update(`id:${id.toLowerCase()};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  expect(
    (await dispatch(new Request(webhookUrl, { method: "POST" }), webhookPath))
      .status,
  ).toBe(401);
  expect(states).toEqual(["pending"]);
  const hook = new Request(webhookUrl, {
    method: "POST",
    headers: { "x-request-id": requestId, "x-signature": `ts=${ts},v1=${signature}` },
  });
  expect((await dispatch(hook, webhookPath)).status).toBe(200);
  expect(states).toEqual(["pending", "paid"]);
});
