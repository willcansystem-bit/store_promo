import { strict as assert } from "node:assert";
import { serveCheckout } from "./handler.ts";

const root = "https://store.supabase.example/storepromo-checkout";
const credentials: Record<string, string> = {
  SUPABASE_URL: "https://store.supabase.example",
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
  STOREPROMO_CHECKOUT_STORE_ID: "cbad715b-2520-4278-8463-ed0dc127dcbc",
  STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN: "test-only",
  STOREPROMO_MERCADO_PAGO_SELLER_ID: "1234",
  STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET: "test-only",
};
const read = (name: string) => credentials[name];

Deno.test("pagamento permanece desativado sem credenciais", async () => {
  const result = await serveCheckout(new Request(root), () => undefined);
  assert.deepEqual(await result.json(), { storeId: null });
  const attempt = await serveCheckout(new Request(root, { method: "POST" }), () => undefined);
  assert.equal(attempt.status, 503);
});

Deno.test("Android e iOS recebem CORS e somente o ID público da loja", async () => {
  for (const origin of ["https://localhost", "capacitor://localhost"]) {
    const headers = { Origin: origin };
    const options = await serveCheckout(new Request(root, { method: "OPTIONS", headers }), read);
    assert.equal(options.status, 204);
    assert.equal(options.headers.get("Access-Control-Allow-Origin"), origin);
    const result = await serveCheckout(new Request(root, { headers }), read);
    assert.equal(result.headers.get("Access-Control-Allow-Origin"), origin);
    assert.deepEqual(await result.json(), { storeId: credentials.STOREPROMO_CHECKOUT_STORE_ID });
  }
  const external = await serveCheckout(new Request(root, { headers: { Origin: "https://example.org" } }), read);
  assert.equal(external.status, 403);
});

Deno.test("pedidos exigem sessão e o webhook exige assinatura", async () => {
  for (const [suffix, method] of [["", "POST"], ["?pedidos", "GET"], ["/webhook", "POST"]]) {
    const result = await serveCheckout(new Request(root + suffix, { method }), read);
    assert.equal(result.status, 401);
  }
  assert.equal((await serveCheckout(new Request(root + "/other"), read)).status, 404);
});

Deno.test("retorno fixo ignora status e destinos informados no navegador", async () => {
  const result = await serveCheckout(new Request(root + "/retorno?status=paid&next=evil"), () => undefined);
  assert.equal(result.status, 302);
  assert.equal(result.headers.get("location"), "com.storepromo.app://auth/conta?pagamento=retorno");
});
