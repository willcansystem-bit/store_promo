import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { brl, demo, productAvailability, storepromoClient } from "@/lib/storepromo";
import { demoBuyerId, useBuyerProfile } from "@/lib/storepromo-buyer";
import { getProductOffer } from "@/lib/storepromo-offers";
import { openStorePromoPayment } from "@/lib/storepromo-mobile";
import { PickupFields, validatePickup } from "./PickupFields";
import { BuyerAddress, BuyerAddressInputs } from "./BuyerProfile";
import { useMarketViewer } from "@/lib/storepromo-cart";
import { demoOrdersKey, readDemoOrders, saveDemoOrders } from "@/lib/storepromo-demo-orders";
import {
  pickupSummary, buyerAddressSchema, fulfillmentLabels, fulfillmentSteps, orderStatuses,
  type FulfillmentMethod, type OrderAddress, type OrderTracking,
} from "@/lib/storepromo-order";
import {
  checkoutAccessToken,
  checkoutEndpoint,
  requestProductPayment,
  rememberCheckoutProduct,
  useCheckoutStore,
} from "@/lib/storepromo-checkout";
import type { Product, Store } from "@/lib/storepromo";

type BuyerOrder = Partial<OrderTracking> & {
  id: string;
  store_name: string;
  item_name: string;
  quantity: number;
  total_cents: number;
  status: string;
  checkout_url: string | null;
  buyer_note?: string | null;
};

export function ProductCheckout({
  product,
  shop,
  enabled,
}: {
  product: Product;
  shop: Pick<Store, "name" | "slug" | "pickup" | "delivery">;
  enabled: boolean;
}) {
  const cache = useQueryClient();
  const viewer = useMarketViewer();
  const available = productAvailability(shop, product);
  const canReceive = available.pickup || available.delivery;
  const simulation = demo && canReceive;
  const canStart = canReceive && (enabled || simulation);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const variants = (product.variants ?? []).filter((variant) => variant.stock > 0);
  const [variantId, setVariantId] = useState("");
  const [chosenMethod, setMethod] = useState<FulfillmentMethod>("pickup");
  const method = available[chosenMethod] ? chosenMethod : available.pickup ? "pickup" : "delivery";
  const [pickup, setPickup] = useState({ name: "", date: "", time: "" });
  const [addressChoice, setAddressChoice] = useState<"saved" | "other">();
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [demoOrderSaved, setDemoOrderSaved] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const profile = useBuyerProfile(open && canStart ? (simulation ? demoBuyerId : viewer) : null);
  const alternateAddress = method === "delivery" && (addressChoice === "other" || !profile.data);
  const [message, setMessage] = useState("");
  const selected = variants.find(({ id }) => id === variantId);
  const max = Math.min(20, selected?.stock ?? product.stock);
  const unitPrice = getProductOffer(product)?.price ?? product.price_cents;
  const total = unitPrice * Number(quantity);
  const incompleteDemoProfile = simulation && method === "pickup" && !profile.data;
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
    let fulfillment: { method: "delivery"; address: OrderAddress } | { method: "pickup"; pickup: typeof pickup };
    if (method === "delivery") {
      const parsed = buyerAddressSchema.safeParse(alternateAddress ? Object.fromEntries(fields) : profile.data);
      if (!parsed.success) {
        setMessage("Confira o nome do destinatário e o endereço de entrega.");
        return;
      }
      fulfillment = { method, address: parsed.data };
    } else {
      const result = validatePickup(pickup, shop.name, simulation);
      if (!result.data) {
        setMessage(result.error);
        return;
      }
      fulfillment = { method, pickup: result.data };
    }
    setBusy(true);
    setNeedsLogin(false);
    setNeedsProfile(false);
    setMessage("");
    try {
      if (simulation) {
        const methodValue = fields.get("demo_payment");
        const order = {
          id: crypto.randomUUID(),
          product: selected ? product.name + " · " + selected.name : product.name,
          shop: shop.name,
          total: (getProductOffer(product)?.price ?? product.price_cents) * units,
          quantity: units,
          method: methodValue === "Cartão" ? "Cartão" as const : "Pix" as const,
          productId: product.id,
          fulfillmentMethod: method,
          ...(fulfillment.method === "pickup" ? { pickup: fulfillment.pickup } : { address: fulfillment.address }),
        };
        cache.setQueryData(demoOrdersKey, saveDemoOrders([order]));
        setDemoOrderSaved(true);
        return;
      }

      const result = await requestProductPayment({
        storeId: product.store_id, productId: product.id, variantId: selected?.id ?? null,
        quantity: units, fulfillment,
      });
      if (result.code === "login_required") {
        setNeedsLogin(true);
        return;
      }
      if (result.code === "buyer_profile_required") {
        setNeedsProfile(true);
        return;
      }
      if (!result.url) {
        setMessage(result.error ?? "Não foi possível abrir o pagamento.");
        return;
      }
      await openStorePromoPayment(result.url);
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
              Compra de teste. Use apenas dados fictícios.
            </p>
          ) : (
            <p>Pix ou cartão</p>
          )}
          {available.pickup && available.delivery && (
            <label>
              Como deseja receber?
              <select value={method} onChange={(event) =>
                setMethod(event.currentTarget.value === "delivery" ? "delivery" : "pickup")}>
                <option value="pickup">Retirar na loja</option>
                <option value="delivery">Receber no endereço</option>
              </select>
            </label>
          )}
          {method === "delivery" ? (
            <>
              {profile.data && (
                <label>
                  Endereço deste pedido
                  <select value={alternateAddress ? "other" : "saved"} onChange={(event) =>
                    setAddressChoice(event.currentTarget.value === "other" ? "other" : "saved")}>
                    <option value="saved">Usar endereço cadastrado</option>
                    <option value="other">Usar outro endereço</option>
                  </select>
                </label>
              )}
              {alternateAddress ? (
                <fieldset className="sp-delivery-address" disabled={busy}>
                  <legend>Endereço de entrega deste pedido</legend>
                  <BuyerAddressInputs details={null} />
                </fieldset>
              ) : profile.data && <BuyerAddress profile={profile.data} />}
            </>
          ) : (
            <>
              {simulation && profile.data && <BuyerAddress profile={profile.data} />}
              {!incompleteDemoProfile && (
                <PickupFields store={shop.name} value={pickup} onChange={setPickup}
                  simulation={simulation} disabled={busy || demoOrderSaved} />
              )}
            </>
          )}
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
            <input name="quantity" type="number" min={1} max={max} value={quantity}
              onChange={(event) => setQuantity(event.target.value)} required />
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
                : "Entre para comprar"}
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
                {order.items && order.items.length > 1 && (
                  <ul aria-label="Produtos no pedido">
                    {order.items.map((item) => (
                      <li key={item.name}>
                        {item.name} · {item.quantity} un.
                        {item.fulfillmentMethod && (
                          <> · {item.fulfillmentMethod === "pickup" ? "Retirada" : "Entrega"}</>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {order.pickup && (
                  <p>
                    Retirada em {order.pickup.date.split("-").reverse().join("/")} às {order.pickup.time}
                    {" · "}Quem vai retirar: {order.pickup.name}
                  </p>
                )}
                {order.note && <p>Recado para a loja: {order.note}</p>}
                {order.address && <BuyerAddress profile={order.address} />}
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
  const cache = useQueryClient();
  const storeId = useCheckoutStore(true);
  const ordersKey = ["storepromo", "checkout-orders", buyerId];
  const query = useQuery({
    queryKey: ordersKey,
    enabled: Boolean(storeId),
    gcTime: 0,
    retry: false,
    refetchInterval: 15_000,
    queryFn: async () => {
      const token = await checkoutAccessToken();
      if (!token) throw new Error("Sessão indisponível");
      const result = await fetch(checkoutEndpoint + "?pedidos", {
        headers: { Authorization: "Bearer " + token },
      });
      if (!result.ok) throw new Error("Pedidos indisponíveis");
      const data: { orders: BuyerOrder[] } = await result.json();
      return data.orders;
    },
  });
  useEffect(() => {
    if (!storeId) return;
    const db = storepromoClient();
    if (typeof db.channel !== "function") return;
    const channel = db.channel("storepromo:buyer-orders:" + buyerId)
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "storepromo_checkout_orders",
        filter: "buyer_id=eq." + buyerId,
      }, () => void cache.invalidateQueries({ queryKey: ["storepromo", "checkout-orders", buyerId] }))
      .subscribe();
    return () => { void db.removeChannel(channel); };
  }, [buyerId, cache, storeId]);
  if (!storeId) return null;

  return (
    <section id="pedidos" aria-label="Meus pedidos" className="grid gap-3 border-t pt-3">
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
                <OrderProgress order={order} />
                {order.payment_group && order.payment_total_cents && (
                  <p>Compra conjunta {order.payment_group.slice(0, 8)} · Total {brl.format(order.payment_total_cents / 100)}</p>
                )}
                {order.pickup_details && <p>{pickupSummary(order.pickup_details)}</p>}
                {order.buyer_note && <p>Recado para a loja: {order.buyer_note}</p>}
                {order.delivery_address && <BuyerAddress profile={order.delivery_address} />}
                <small>Pedido {order.id}</small>
              </div>
              {order.checkout_url && (
                <a href={order.checkout_url} className="sp-outline">
                  {order.payment_group ? "Abrir pagamento conjunto" : "Abrir pagamento"}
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

function OrderProgress({ order }: { order: BuyerOrder }) {
  if (order.status !== "paid" || !order.fulfillment_method || !order.fulfillment_status) return null;
  const stages = fulfillmentSteps[order.fulfillment_method];
  const active = stages.indexOf(order.fulfillment_status);
  return (
    <ol className="sp-order-progress" aria-label="Andamento do pedido">
      {stages.map((stage, index) => (
        <li key={stage} aria-current={index === active ? "step" : undefined} data-reached={index <= active}>
          {fulfillmentLabels[stage]}
        </li>
      ))}
    </ol>
  );
}
