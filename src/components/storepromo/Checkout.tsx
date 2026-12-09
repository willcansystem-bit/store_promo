import { useId, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { z } from "zod";
import { brl, demo, storepromoClient } from "@/lib/storepromo";
import { demoBuyerId, useBuyerProfile } from "@/lib/storepromo-buyer";
import { getProductOffer } from "@/lib/storepromo-offers";
import { BuyerAddress } from "./BuyerProfile";
import {
  checkoutEndpoint,
  rememberCheckoutProduct,
  useCheckoutStore,
} from "@/lib/storepromo-checkout";
import type { Product, Store } from "@/lib/storepromo";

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

const demoOrdersKey = ["storepromo", "demo-checkout-orders"] as const;
const demoStorageKey = "storepromo:demo-orders";
const demoOrder = z.object({
  id: z.string(),
  product: z.string(),
  shop: z.string(),
  total: z.number(),
  quantity: z.number(),
  method: z.enum(["Pix", "Cartão"]),
});

function readDemoOrders() {
  const stored = sessionStorage.getItem(demoStorageKey);
  return stored ? demoOrder.array().parse(JSON.parse(stored)) : [];
}

export function ProductCheckout({
  product,
  shop,
  enabled,
}: {
  product: Product;
  shop: Pick<Store, "name" | "slug" | "pickup">;
  enabled: boolean;
}) {
  const cache = useQueryClient();
  const simulation = demo && shop.pickup;
  const canStart = enabled || simulation;
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const variants = (product.variants ?? []).filter((variant) => variant.stock > 0);
  const [variantId, setVariantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [demoOrderSaved, setDemoOrderSaved] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const profile = useBuyerProfile(simulation && open ? demoBuyerId : null);
  const [message, setMessage] = useState("");
  const selected = variants.find(({ id }) => id === variantId);
  const max = Math.min(20, selected?.stock ?? product.stock);
  const unitPrice = getProductOffer(product)?.price ?? product.price_cents;
  const total = unitPrice * Number(quantity);
  const incompleteDemoProfile = simulation && !profile.data;
  const rememberProduct = () => rememberCheckoutProduct(shop.slug, product.id);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canStart || demoOrderSaved || incompleteDemoProfile) return;
    const fields = new FormData(event.currentTarget);
    const units = Number(fields.get("quantity"));
    if (!Number.isInteger(units) || units < 1 || units > max || (variants.length && !selected)) {
      setMessage("Confira a opção e a quantidade disponível.");
      return;
    }
    setBusy(true);
    setNeedsLogin(false);
    setNeedsProfile(false);
    setMessage("");
    try {
      if (simulation) {
        const order = demoOrder.parse({
          id: crypto.randomUUID(),
          product: selected ? product.name + " · " + selected.name : product.name,
          shop: shop.name,
          total: (getProductOffer(product)?.price ?? product.price_cents) * units,
          quantity: units,
          method: fields.get("demo_payment"),
        });
        const orders = [order, ...readDemoOrders()];
        sessionStorage.setItem(demoStorageKey, JSON.stringify(orders));
        cache.setQueryData(demoOrdersKey, orders);
        setDemoOrderSaved(true);
        return;
      }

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
          quantity: units,
        }),
      });
      if (reply.status === 401) {
        setNeedsLogin(true);
        return;
      }
      const result: { url?: string; error?: string; code?: string } = await reply.json();
      if (result.code === "buyer_profile_required") {
        setNeedsProfile(true);
        return;
      }
      if (!reply.ok || !result.url) {
        setMessage(result.error ?? "Não foi possível abrir o pagamento.");
        return;
      }
      window.location.assign(result.url);
    } catch {
      setMessage(
        simulation
          ? "Não foi possível registrar a compra de teste."
          : "Não foi possível abrir o pagamento. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sp-product-checkout">
      <button
        type="button"
        className={canStart ? "sp-product-action sp-purchase-action w-full" : "sp-product-action w-full"}
        disabled={!canStart}
        data-storepromo-auth=""
        aria-expanded={canStart && open}
        aria-controls={canStart ? panelId : undefined}
        aria-describedby={canStart ? undefined : panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {simulation ? "Simular compra" : "Comprar agora"}
      </button>
      {canStart ? (
        <form id={panelId} className={open ? "sp-form" : "hidden"} hidden={!open} onSubmit={submit}>
          {simulation ? (
            <p className="sp-demo">
              Compra de teste com retirada na loja. Use apenas dados fictícios.
            </p>
          ) : (
            <p>Pix ou cartão com retirada na loja</p>
          )}
          {simulation && profile.data && <BuyerAddress profile={profile.data} />}
          {variants.length > 0 && (
            <label>
              Opção
              <select
                value={variantId}
                onChange={(event) => {
                  setVariantId(event.target.value);
                  setQuantity("1");
                }}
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
              name="quantity"
              type="number"
              min={1}
              max={max}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </label>
          {simulation && (
            <>
              <p>
                Total de teste <strong>{brl.format(total / 100)}</strong>
              </p>
              <label>
                Pagamento fictício
                <select name="demo_payment" defaultValue="Pix">
                  <option value="Pix">Pix de teste</option>
                  <option value="Cartão">Cartão de teste</option>
                </select>
              </label>
            </>
          )}
          {demoOrderSaved ? (
            <div className="grid gap-2">
              <p role="status">Pedido de teste registrado. Nenhuma cobrança foi realizada.</p>
              <Link to="/conta" className="sp-shop-link">
                Ver pedidos de teste
              </Link>
            </div>
          ) : incompleteDemoProfile ? (
            profile.isPending ? (
              <p role="status">Consultando cadastro…</p>
            ) : (
              <Link
                to="/conta"
                search={{ cadastro: "endereco" }}
                className="sp-shop-link"
                onClick={rememberProduct}
              >
                Completar cadastro de teste
              </Link>
            )
          ) : (
            <button type="submit" className="sp-button sp-purchase-action" disabled={busy}>
              {simulation
                ? "Confirmar compra de teste"
                : busy
                  ? "Abrindo pagamento…"
                  : "Continuar no Mercado Pago"}
            </button>
          )}
          {(needsLogin || needsProfile) && (
            <Link
              to="/conta"
              search={needsProfile ? { cadastro: "endereco" } : {}}
              className="sp-shop-link"
              onClick={rememberProduct}
            >
              {needsProfile
                ? "Complete seu cadastro para comprar"
                : "Entre com Google para comprar"}
            </Link>
          )}
          {message && <p role="alert">{message}</p>}
        </form>
      ) : (
        <p id={panelId} className="mt-1.5 text-xs">
          Pagamento online indisponível nesta loja.
        </p>
      )}
    </div>
  );
}

export function DemoCheckoutOrders() {
  const query = useQuery({
    queryKey: demoOrdersKey,
    queryFn: readDemoOrders,
    gcTime: 0,
    retry: false,
  });
  return (
    <section aria-label="Meus pedidos de teste" className="grid gap-2 border-t pt-3">
      <h2>Meus pedidos de teste</h2>
      {query.isError ? (
        <p role="alert">Não foi possível consultar os pedidos de teste.</p>
      ) : query.isPending ? (
        <p role="status">Carregando pedidos de teste…</p>
      ) : query.data.length ? (
        <ul className="sp-product-list">
          {query.data.map((order) => (
            <li key={order.id}>
              <div>
                <strong>{order.product}</strong>
                <p>
                  {order.shop} · {order.quantity} un. · {brl.format(order.total / 100)}
                </p>
                <p>{order.method} simulado · Sem cobrança</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>Você ainda não tem pedidos de teste.</p>
      )}
    </section>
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
