import { checkCheckoutConfig } from "../../../src/lib/storepromo-checkout-config.server.ts";
import { handleStorePromoCheckout } from "../../../src/lib/storepromo-checkout.server.ts";

const base = "/storepromo-checkout";
const origins = new Set(["https://localhost", "capacitor://localhost"]);
type ReadEnv = (name: string) => string | undefined;

function edgeConfig(read: ReadEnv) {
  const origin = read("SUPABASE_URL");
  let key = read("STOREPROMO_CHECKOUT_SUPABASE_KEY");
  if (!key) {
    try {
      const keys = JSON.parse(read("SUPABASE_SECRET_KEYS") ?? "{}");
      if (typeof keys?.default === "string") key = keys.default;
    } catch {
      return null;
    }
  }
  const { config } = checkCheckoutConfig({
    VITE_STOREPROMO_SUPABASE_URL: origin,
    STOREPROMO_CHECKOUT_ORIGIN: origin,
    STOREPROMO_CHECKOUT_SUPABASE_KEY: key,
    STOREPROMO_CHECKOUT_STORE_ID: read("STOREPROMO_CHECKOUT_STORE_ID"),
    STOREPROMO_MERCADO_PAGO_SELLER_ID: read("STOREPROMO_MERCADO_PAGO_SELLER_ID"),
    STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN: read("STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN"),
    STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET: read("STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET"),
  });
  return config && { ...config, returnUrl: config.origin + "/functions/v1" + base + "/retorno" };
}

export async function serveCheckout(request: Request, read: ReadEnv): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/^\/functions\/v1(?=\/)/, "").replace(/\/$/, "");
  if (path === base + "/retorno") {
    if (request.method !== "GET") return new Response(null, { status: 405 });
    return new Response(null, {
      status: 302,
      headers: { Location: "com.storepromo.app://auth/conta?pagamento=retorno", "Cache-Control": "no-store" },
    });
  }
  if (path === base + "/webhook") {
    return handleStorePromoCheckout(request, "/api/storepromo/mercadopago/webhook", edgeConfig(read));
  }
  if (path !== base) return new Response(null, { status: 404 });
  const origin = request.headers.get("Origin");
  if (origin && !origins.has(origin)) return new Response(null, { status: 403 });
  const cors = new Headers({ Vary: "Origin" });
  if (origin) cors.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    cors.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    cors.set("Access-Control-Allow-Headers", "authorization, content-type, apikey, x-client-info");
    return new Response(null, { status: 204, headers: cors });
  }
  const result = await handleStorePromoCheckout(request, "/api/storepromo/checkout", edgeConfig(read));
  cors.forEach((value, name) => result.headers.set(name, value));
  return result;
}
