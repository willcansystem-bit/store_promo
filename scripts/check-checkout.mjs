import { checkCheckoutConfig } from "../src/lib/storepromo-checkout-config.server.ts";

const env = process.env;
const { issues, config } = checkCheckoutConfig(env);
const report = (message) => {
  console.error("Pendente — " + message);
  process.exitCode = 1;
};
for (const key of issues) report(key + (env[key]?.trim() ? " com formato inválido" : " sem valor"));

const url = URL.parse(env.VITE_STOREPROMO_SUPABASE_URL ?? "");
const storeId = env.STOREPROMO_CHECKOUT_STORE_ID?.trim();
const publicKey = env.VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY?.trim();

async function readCatalog(table, query) {
  const endpoint = new URL("/rest/v1/" + table, url);
  endpoint.search = new URLSearchParams(query);
  const result = await fetch(endpoint, {
    headers: { apikey: publicKey },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw new Error(String(result.status));
  return await result.json();
}

if (url?.origin !== "https://ktpdyrzndjirifynfsep.supabase.co" || issues.includes("VITE_STOREPROMO_SUPABASE_URL")) {
  report("O destino não corresponde ao Supabase do StorePromo. Consulta cancelada.");
} else if (!publicKey || publicKey.startsWith("sb_secret_")) {
  report("Verifique a chave pública VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY.");
} else if (!issues.includes("STOREPROMO_CHECKOUT_STORE_ID")) {
  try {
    const [store] = await readCatalog("storepromo_stores", {
      select: "status,pickup,delivery", id: "eq." + storeId, status: "eq.approved",
    });
    if (!store) {
      report("Loja piloto não encontrada entre as lojas aprovadas.");
    } else {
      console.log("Loja piloto aprovada.");
      const modes = ["pickup", "delivery"].filter(mode => store[mode]);
      const products = modes.length ? await readCatalog("storepromo_products", {
        select: "id", store_id: "eq." + storeId, active: "eq.true", made_to_order: "eq.false",
        stock: "gt.0", or: "(fulfillment_mode.is.null,fulfillment_mode.in.(both," + modes.join(",") + "))",
        limit: "2",
      }) : [];
      if (!products.length) report("Nenhum produto disponível para pagamento na loja piloto.");
      else console.log(products.length === 1
        ? "Um produto disponível. Para testar dois produtos diferentes, será preciso outro anúncio em estoque."
        : "Há pelo menos dois produtos disponíveis para testar a compra conjunta.");
    }
  } catch (error) {
    report("Falha ao consultar o catálogo público" + (/^\d{3}$/.test(error.message) ? " (HTTP " + error.message + ")" : "") + ".");
  }
}

if (config && !process.exitCode) {
  console.log("Configuração preenchida. A validade das credenciais e a entrega dos webhooks ainda exigem homologação.");
}
