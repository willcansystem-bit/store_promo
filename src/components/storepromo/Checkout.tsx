import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { brl, storepromoClient } from "@/lib/storepromo";
import { checkoutEndpoint, useCheckoutStore } from "@/lib/storepromo-checkout";
import type { Product } from "@/lib/storepromo";

const orderStatuses: Record<string, string> = {
  pending: "Aguardando pagamento",
  paid: "Pagamento confirmado",
  canceled: "Pagamento cancelado",
  expired: "Prazo de pagamento encerrado",
  refunded: "Pagamento reembolsado",
  review: "Pagamento em revisão",
};

type BuyerOrder = {
  id: string;
  store_name: string;
  item_name: string;
  quantity: number;
  total_cents: number;
  status: string;
  checkout_url: string | null;
};

async function accessToken() {
  const { data, error } = await storepromoClient().auth.getSession();
  if (error) throw error;
  return data.session?.access_token;
}

export function ProductCheckout({ product }: { product: Product }) {
  const variants = (product.variants ?? []).filter((variant) => variant.stock > 0);
  const [variantId, setVariantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [message, setMessage] = useState("");
  const selected = variants.find(({ id }) => id === variantId);
  const max = Math.min(20, selected?.stock ?? product.stock);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const quantity = Number(new FormData(event.currentTarget).get("quantity"));
    setBusy(true);
    setNeedsLogin(false);
    setMessage("");
    try {
      const token = await accessToken();
      if (!token) {
        setNeedsLogin(true);
        return;
      }
      const reply = await fetch(checkoutEndpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: product.store_id,
          productId: product.id,
          variantId: selected?.id ?? null,
          quantity,
        }),
      });
      if (reply.status === 401) {
        setNeedsLogin(true);
        return;
      }
      const result: { url?: string; error?: string } = await reply.json();
      if (!reply.ok || !result.url) {
        setMessage(result.error ?? "Não foi possível abrir o pagamento.");
        return;
      }
      window.location.assign(result.url);
    } catch {
      setMessage("Não foi possível abrir o pagamento. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="sp-product-checkout">
      <summary className="sp-product-action">Comprar com Pix ou cartão</summary>
      <form className="sp-form" onSubmit={submit}>
        <p>Retirada na loja</p>
        {variants.length > 0 && (
          <label>
            Opção
            <select
              value={variantId}
              onChange={(event) => setVariantId(event.target.value)}
              required
            >
              <option value="">Escolha uma opção</option>
              {variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Quantidade
          <input
            key={variantId}
            name="quantity"
            type="number"
            min={1}
            max={max}
            defaultValue={1}
            required
          />
        </label>
        <button type="submit" className="sp-button" disabled={busy}>
          {busy ? "Abrindo pagamento…" : "Continuar no Mercado Pago"}
        </button>
        {needsLogin && (
          <Link to="/conta" className="sp-shop-link">
            Entre com Google para comprar
          </Link>
        )}
        {message && <p role="alert">{message}</p>}
      </form>
    </details>
  );
}

export function BuyerCheckoutOrders({ buyerId }: { buyerId: string }) {
  const storeId = useCheckoutStore(true);
  const query = useQuery({
    queryKey: ["storepromo", "checkout-orders", buyerId],
    enabled: Boolean(storeId),
    gcTime: 0,
    retry: false,
    refetchInterval: ({ state }) =>
      state.data?.some((order) => order.status === "pending") ? 10_000 : false,
    queryFn: async () => {
      const token = await accessToken();
      if (!token) throw new Error("Sessão indisponível");
      const result = await fetch(checkoutEndpoint + "?pedidos", {
        headers: { Authorization: "Bearer " + token },
      });
      if (!result.ok) throw new Error("Pedidos indisponíveis");
      const data: { orders: BuyerOrder[] } = await result.json();
      return data.orders;
    },
  });
  if (!storeId) return null;

  return (
    <section aria-label="Meus pedidos" className="grid gap-3 border-t pt-3">
      <h2>Meus pedidos</h2>
      {query.isPending ? (
        <p role="status">Carregando pedidos…</p>
      ) : query.isError ? (
        <p role="alert">
          Não foi possível consultar pedidos.{" "}
          <button type="button" onClick={() => void query.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : query.data.length ? (
        <ul className="sp-product-list">
          {query.data.map((order) => (
            <li key={order.id}>
              <div>
                <strong>{order.item_name}</strong>
                <p>
                  {order.store_name} · {order.quantity} un. · {brl.format(order.total_cents / 100)}
                </p>
                <p>{orderStatuses[order.status] ?? "Aguardando atualização"}</p>
                <small>Pedido {order.id}</small>
              </div>
              {order.checkout_url && (
                <a href={order.checkout_url} className="sp-outline">
                  Abrir pagamento
                </a>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Você ainda não tem pedidos.</p>
      )}
    </section>
  );
}
