const endpoint = "https://ktpdyrzndjirifynfsep.supabase.co/functions/v1/storepromo-checkout";
const origin = "https://localhost";
const pilot = process.env.STOREPROMO_CHECKOUT_STORE_ID?.trim();

async function probe(path, method = "GET") {
  try {
    return await fetch(endpoint + path, {
      method,
      headers: path ? {} : { Origin: origin },
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return null;
  }
}

function check(label, result, ok) {
  const status = result ? "HTTP " + result.status : "sem resposta";
  console.log(ok ? "OK" : "Pendente", label, status);
  if (!ok) process.exitCode = 1;
}

const [base, preflight, back, webhook] = await Promise.all([
  probe(""), probe("", "OPTIONS"), probe("/retorno"), probe("/webhook"),
]);
if (base?.status === 401 && back?.status === 401 && webhook?.status === 401) {
  const failure = await base.json().catch(() => null);
  if (failure?.code === "UNAUTHORIZED_NO_AUTH_HEADER") {
    console.error("O Supabase exige autorização antes de executar a função. Confira Verify JWT em storepromo-checkout. O retorno e o webhook precisam chegar sem a chave do app.");
  }
}

const data = base?.status === 200 ? await base.json().catch(() => null) : null;
const disabled = data?.storeId === null;
const enabled = Boolean(pilot && data?.storeId === pilot);
check("Consulta do app", base,
  (disabled || enabled) && base.headers.get("access-control-allow-origin") === origin);
check("Permissão do app", preflight,
  preflight?.status === 204 && preflight.headers.get("access-control-allow-origin") === origin);
check("Retorno ao app", back,
  back?.status === 302 && back.headers.get("location") === "com.storepromo.app://auth/conta?pagamento=retorno");
check("Webhook via GET", webhook,
  (disabled && webhook?.status === 503 && (await webhook.json().catch(() => null))?.error === "Pagamento online indisponível.") ||
  (enabled && webhook?.status === 405));

if (disabled) console.log("Pagamentos desativados na função.");
else if (enabled) console.log("Loja piloto identificada. Credenciais e notificações ainda exigem homologação.");
else if (data) console.error("Confira STOREPROMO_CHECKOUT_STORE_ID e a resposta da função.");
