import { expect, it } from "vitest";
import { checkCheckoutConfig } from "@/lib/storepromo-checkout-config.server";

const sample = {
  VITE_STOREPROMO_SUPABASE_URL: "https://store.supabase.example/",
  STOREPROMO_CHECKOUT_STORE_ID: "cbad715b-2520-4278-8463-ed0dc127dcbc",
  STOREPROMO_CHECKOUT_ORIGIN: "https://market.example/",
  STOREPROMO_CHECKOUT_SUPABASE_KEY: "sb_secret_simulated",
  STOREPROMO_MERCADO_PAGO_SELLER_ID: "1234",
  STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN: "test-provider",
  STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET: "test-signature",
};

it("normaliza as origens do checkout sem barra final", () => {
  const { issues, config } = checkCheckoutConfig(sample);
  expect(issues).toEqual([]);
  expect(config?.origin).toBe("https://market.example");
  expect(config?.supabaseUrl).toBe("https://store.supabase.example");
});

it.each(Object.keys(sample))("mantém o checkout inativo quando falta %s", key => {
  expect(checkCheckoutConfig({ ...sample, [key]: " " })).toEqual({ config: null, issues: [key] });
});

it("informa só os nomes dos campos inválidos", () => {
  expect(checkCheckoutConfig({
    ...sample,
    STOREPROMO_CHECKOUT_SUPABASE_KEY: "sb_publishable_example",
    STOREPROMO_CHECKOUT_ORIGIN: "http://example.org/conta",
    STOREPROMO_MERCADO_PAGO_SELLER_ID: "abc",
  })).toEqual({
    config: null,
    issues: ["STOREPROMO_CHECKOUT_ORIGIN", "STOREPROMO_CHECKOUT_SUPABASE_KEY", "STOREPROMO_MERCADO_PAGO_SELLER_ID"],
  });
});
