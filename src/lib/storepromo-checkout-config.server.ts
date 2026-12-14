type Env = Record<string, string | undefined>;

function httpsOrigin(value: string) {
  const url = URL.parse(value);
  return url?.protocol === "https:" && url.href === url.origin + "/" ? url.origin : "";
}

export function checkCheckoutConfig(env: Env) {
  const supabaseUrl = httpsOrigin(env["VITE_STOREPROMO_SUPABASE_URL"] ?? "");
  const origin = httpsOrigin(env["STOREPROMO_CHECKOUT_ORIGIN"] ?? "");
  const storeId = env["STOREPROMO_CHECKOUT_STORE_ID"]?.trim() ?? "";
  const databaseKey = env["STOREPROMO_CHECKOUT_SUPABASE_KEY"]?.trim() ?? "";
  const sellerId = env["STOREPROMO_MERCADO_PAGO_SELLER_ID"]?.trim() ?? "";
  const token = env["STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN"]?.trim() ?? "";
  const signingSecret = env["STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET"]?.trim() ?? "";
  const checks = {
    VITE_STOREPROMO_SUPABASE_URL: Boolean(supabaseUrl),
    STOREPROMO_CHECKOUT_STORE_ID: /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(storeId),
    STOREPROMO_CHECKOUT_ORIGIN: Boolean(origin),
    STOREPROMO_CHECKOUT_SUPABASE_KEY: /^sb_secret_\S+$/.test(databaseKey),
    STOREPROMO_MERCADO_PAGO_SELLER_ID: /^\d{1,20}$/.test(sellerId),
    STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN: Boolean(token),
    STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET: Boolean(signingSecret),
  };
  const issues = Object.entries(checks).filter(([, valid]) => !valid).map(([name]) => name);
  return {
    issues,
    config: issues.length ? null : { supabaseUrl, databaseKey, storeId, origin, token, signingSecret, sellerId },
  };
}
