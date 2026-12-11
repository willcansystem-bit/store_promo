import { useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CreditCard, MapPin, Package, Truck } from "lucide-react";
import { cartLineKey, useMarketViewer, type CartLine } from "@/lib/storepromo-cart";
import { useBuyerProfile } from "@/lib/storepromo-buyer";
import { requestProductPayment } from "@/lib/storepromo-checkout";
import {
  demoCheckoutTotals,
  demoOrdersKey,
  demoPlatformCoupon,
  demoShippingCents,
  demoStoreCoupons,
  pickupDetailsSchema,
  readDemoOrders,
  saveDemoOrders,
} from "@/lib/storepromo-demo-orders";
import { openStorePromoPayment } from "@/lib/storepromo-mobile";
import {
  buyerAddressSchema,
  type FulfillmentMethod,
  type OrderAddress,
} from "@/lib/storepromo-order";
import { brl, demo, productAvailability, type FulfillmentAvailability, type Product, type Store } from "@/lib/storepromo";
import { BuyerAddress, BuyerAddressInputs } from "./BuyerProfile";
import { MarketToolPage } from "./MarketTools";

export type CartCheckoutRow = { line: CartLine; product: Product; store: Store; price: number };
type Draft = {
  method: FulfillmentMethod;
  coupon: string;
  note: string;
  pickup: { name: string; date: string; time: string };
};
type CartGroup = { store: Store; rows: CartCheckoutRow[]; products: number };

function initialDraft(store: Store): Draft {
  return {
    method: store.pickup ? "pickup" : "delivery",
    coupon: "",
    note: "",
    pickup: { name: "", date: "", time: "" },
  };
}

function variantName(row: CartCheckoutRow) {
  return row.product.variants?.find(({ id }) => id === row.line.variantId)?.name;
}

function lineName(row: CartCheckoutRow) {
  const variant = variantName(row);
  return variant ? row.product.name + " · " + variant : row.product.name;
}

function money(cents: number) {
  return brl.format(cents / 100);
}

export function CartCheckout({
  rows,
  checkoutStore,
  onBack,
  onDemoSaved,
}: {
  rows: CartCheckoutRow[];
  checkoutStore?: string | null | undefined;
  onBack: () => void;
  onDemoSaved: (lines: CartLine[]) => void;
}) {
  const client = useQueryClient();
  const viewer = useMarketViewer();
  const profile = useBuyerProfile(viewer);
  const previous = useQuery({
    queryKey: demoOrdersKey,
    queryFn: readDemoOrders,
    enabled: demo,
    retry: false,
  });
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [methods, setMethods] = useState<Record<string, FulfillmentMethod>>({});
  const [platformCoupon, setPlatformCoupon] = useState("");
  const [usePoints, setUsePoints] = useState(false);
  const [alternateAddress, setAlternateAddress] = useState(false);
  const [payment, setPayment] = useState<"Pix" | "Cartão">("Pix");
  const [paymentKey, setPaymentKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [needsProfile, setNeedsProfile] = useState(false);
  const submitting = useRef(false);

  const byStore = new Map<string, CartGroup>();
  for (const row of rows) {
    const group = byStore.get(row.store.id) ?? { store: row.store, rows: [], products: 0 };
    group.rows.push(row);
    group.products += row.price * row.line.quantity;
    byStore.set(row.store.id, group);
  }
  const draftFor = (store: Store) => drafts[store.id] ?? initialDraft(store);
  const methodFor = (row: CartCheckoutRow) => {
    const available = productAvailability(row.store, row.product);
    const chosen = methods[cartLineKey(row.line)] ?? draftFor(row.store).method;
    return available[chosen] ? chosen : available.pickup ? "pickup" : "delivery";
  };
  const groups = [...byStore.values()].map((group) => ({
    ...group,
    hasDelivery: group.rows.some((row) => methodFor(row) === "delivery"),
    hasPickup: group.rows.some((row) => methodFor(row) === "pickup"),
  }));
  const payable = rows.filter(({ store, product }) => {
    const available = productAvailability(store, product);
    return store.id === checkoutStore && (available.pickup || available.delivery);
  });
  const selected = payable.find(({ line }) => cartLineKey(line) === paymentKey) ?? payable[0];
  const deliveryRequired = demo
    ? groups.some(({ hasDelivery }) => hasDelivery)
    : selected !== undefined && methodFor(selected) === "delivery";
  const useNewAddress = deliveryRequired && (alternateAddress || !profile.data);
  const quoteInputs: Parameters<typeof demoCheckoutTotals>[0] = groups.map(({ store, products, hasDelivery }) => ({
    storeId: store.id,
    loyalty: Boolean(store.loyalty_earn_bps),
    products,
    fulfillment: hasDelivery ? "delivery" : "pickup",
    coupon: draftFor(store).coupon,
  }));
  const quotes = demo
    ? demoCheckoutTotals(quoteInputs, previous.data ?? [], platformCoupon, usePoints)
    : [];
  const breakdown = demo
    ? quotes.reduce(
        (totals, group) => ({
          products: totals.products + group.products,
          shipping: totals.shipping + group.shipping,
          couponDiscount: totals.couponDiscount + group.couponDiscount,
          pointsUsed: totals.pointsUsed + group.pointsUsed,
          pointsBalance: totals.pointsBalance + group.pointsBalance,
          total: totals.total + group.total,
        }),
        { products: 0, shipping: 0, couponDiscount: 0, pointsUsed: 0, pointsBalance: 0, total: 0 },
      )
    : {
        products: selected ? selected.price * selected.line.quantity : 0,
        shipping: 0,
        couponDiscount: 0,
        pointsUsed: 0,
        pointsBalance: 0,
        total: selected ? selected.price * selected.line.quantity : 0,
      };

  function change(store: Store, patch: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [store.id]: { ...draftFor(store), ...current[store.id], ...patch },
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || (!demo && !selected)) return;
    setMessage("");
    setNeedsProfile(false);
    let address: OrderAddress | undefined;
    if (deliveryRequired) {
      const values = useNewAddress
        ? Object.fromEntries(new FormData(event.currentTarget))
        : profile.data;
      const parsed = buyerAddressSchema.safeParse(values);
      if (!parsed.success) {
        setMessage("Confira os campos do endereço de entrega.");
        return;
      }
      address = parsed.data;
    }
    const pickups = new Map<string, Draft["pickup"]>();
    if (demo) {
      for (const { store, hasPickup } of groups) {
        if (!hasPickup) continue;
        const result = pickupDetailsSchema.safeParse(draftFor(store).pickup);
        if (!result.success) {
          setMessage("Informe quem vai retirar, a data e o horário de retirada em " + store.name + ".");
          return;
        }
        if (new Date(result.data.date + "T" + result.data.time).getTime() <= Date.now()) {
          setMessage("Escolha uma data e um horário futuros para a retirada em " + store.name + ".");
          return;
        }
        pickups.set(store.id, result.data);
      }
    }
    submitting.current = true;
    setBusy(true);
    try {
      if (demo) {
        const latest = demoCheckoutTotals(quoteInputs, readDemoOrders(), platformCoupon, usePoints);
        const orders = groups.map(({ store, rows: groupRows, hasDelivery, hasPickup }, index) => {
          const quote = latest[index]!;
          const draft = draftFor(store);
          const items = groupRows.map((row) => ({
            productId: row.product.id,
            name: lineName(row),
            quantity: row.line.quantity,
            fulfillmentMethod: methodFor(row),
          }));
          return {
            id: crypto.randomUUID(),
            product: items.length === 1 ? items[0]!.name : items.length + " produtos",
            shop: store.name,
            storeId: store.id,
            total: quote.total,
            quantity: items.reduce((sum, item) => sum + item.quantity, 0),
            method: payment,
            fulfillmentMethod: hasDelivery && hasPickup ? undefined : items[0]?.fulfillmentMethod,
            address: hasDelivery ? address : undefined,
            pickup: pickups.get(store.id),
            items,
            shipping: quote.shipping,
            couponDiscount: quote.couponDiscount,
            pointsUsed: quote.pointsUsed,
            note: draft.note.trim() || undefined,
          };
        });
        client.setQueryData(demoOrdersKey, saveDemoOrders(orders));
        onDemoSaved(rows.map(({ line }) => line));
        return;
      }
      if (!selected) return;
      const draft = draftFor(selected.store);
      const result = await requestProductPayment({
        storeId: selected.store.id,
        productId: selected.product.id,
        variantId: selected.line.variantId,
        quantity: selected.line.quantity,
        ...(methodFor(selected) === "delivery" && address
          ? { fulfillment: { method: "delivery", address } }
          : {}),
        ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
      });
      if (result.code === "buyer_profile_required" || result.code === "login_required")
        setNeedsProfile(true);
      if (!result.url)
        setMessage(result.error ?? "Entre na sua conta e confira o cadastro para finalizar.");
      else await openStorePromoPayment(result.url);
    } catch {
      setMessage(
        demo
          ? "Não foi possível registrar o pedido de teste."
          : "Não foi possível abrir o pagamento.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <MarketToolPage title="Comprar" className="sp-shopping-cart sp-checkout-page">
      <button type="button" className="sp-cart-text-action" onClick={onBack} disabled={busy}>
        <ArrowLeft size={16} aria-hidden="true" /> Voltar ao carrinho
      </button>
      {demo ? (
        <p className="sp-demo">Compra demonstrativa. Use dados fictícios.</p>
      ) : !payable.length ? (
        <p role="status">O pagamento online está indisponível para as lojas selecionadas.</p>
      ) : payable.length !== rows.length || payable.length > 1 ? (
        <p>Escolha um item da loja habilitada para este pagamento.</p>
      ) : null}
      <form className="sp-cart-checkout-form" onSubmit={(event) => void submit(event)}>
        <section className="sp-cart-checkout-panel" aria-label="Endereço">
          <h2>
            <MapPin size={18} aria-hidden="true" /> Endereço
          </h2>
          {profile.isPending ? (
            <p role="status">Consultando endereço cadastrado…</p>
          ) : deliveryRequired ? (
            <>
              {profile.data && (
                <label className="sp-checkout-choice">
                  <input
                    type="checkbox"
                    checked={alternateAddress}
                    onChange={(event) => setAlternateAddress(event.currentTarget.checked)}
                  />
                  Usar outro endereço neste pedido
                </label>
              )}
              {useNewAddress ? (
                <div className="sp-form">
                  <BuyerAddressInputs details={null} />
                </div>
              ) : (
                profile.data && <BuyerAddress profile={profile.data} />
              )}
            </>
          ) : (
            <>
              {profile.data ? <BuyerAddress profile={profile.data} /> : <p>Retirada na loja.</p>}
              {!demo && (
                <Link to="/conta" search={{ cadastro: "endereco" }} className="sp-shop-link">
                  Editar cadastro
                </Link>
              )}
            </>
          )}
        </section>
        {groups.map(({ store, rows: storeRows, hasPickup, hasDelivery }) => {
          const draft = draftFor(store);
          const active = demo || selected?.store.id === store.id;
          const choosePerItem = demo && storeRows.length > 1;
          const currentRow = demo ? storeRows[0] : selected;
          const showDelivery = demo ? hasDelivery : currentRow && methodFor(currentRow) === "delivery";
          return (
            <section
              key={store.id}
              className="sp-cart-checkout-panel"
              aria-label={"Compra em " + store.name}
            >
              <h2>{store.name}</h2>
              <ul className="sp-checkout-lines" aria-label={"Itens selecionados de " + store.name}>
                {storeRows.map((row) => (
                  <li key={cartLineKey(row.line)}>
                    {!demo && payable.length > 1 && payable.includes(row) && (
                      <input
                        type="radio"
                        name="payable"
                        checked={row === selected}
                        aria-label={"Pagar " + lineName(row)}
                        onChange={() => setPaymentKey(cartLineKey(row.line))}
                      />
                    )}
                    <span className="sp-cart-picture">
                      {row.product.image_url ? (
                        <img src={row.product.image_url} alt="" loading="lazy" />
                      ) : (
                        <Package size={22} aria-hidden="true" />
                      )}
                    </span>
                    <span>
                      <strong>{row.product.name}</strong>
                      {variantName(row) && <small>{variantName(row)}</small>}
                      <small>{row.line.quantity} un.</small>
                    </span>
                    <strong>{money(row.price * row.line.quantity)}</strong>
                  </li>
                ))}
              </ul>
              {active && (
                <>
                  {demo && (
                    <CouponInput
                      label={"Cupom de " + store.name}
                      valid={demoStoreCoupons}
                      applied={draft.coupon}
                      onChange={(coupon) => change(store, { coupon })}
                    />
                  )}
                  <label>
                    Mensagem para {store.name}
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={draft.note}
                      onChange={(event) => change(store, { note: event.currentTarget.value })}
                    />
                  </label>
                  {choosePerItem ? (
                    <fieldset className="sp-checkout-payment">
                      <legend>Entrega ou retirada por produto</legend>
                      {storeRows.map((row) => {
                        const key = cartLineKey(row.line);
                        return (
                          <FulfillmentSelect
                            key={key}
                            label={lineName(row)}
                            availability={productAvailability(store, row.product)}
                            value={methodFor(row)}
                            onChange={(method) => setMethods((current) => ({ ...current, [key]: method }))}
                          />
                        );
                      })}
                    </fieldset>
                  ) : currentRow && (
                    <FulfillmentSelect
                      label={"Entrega ou retirada · " + store.name}
                      availability={productAvailability(store, currentRow.product)}
                      value={methodFor(currentRow)}
                      onChange={(method) => change(store, { method })}
                    />
                  )}
                  {demo && hasPickup && (
                    <fieldset className="sp-checkout-payment">
                      <legend>Retirada em {store.name}</legend>
                      <p className="sp-cart-note">Os produtos marcados para retirada serão retirados juntos. O horário é sugerido.</p>
                      <label>
                        Quem vai retirar
                        <input
                          required
                          maxLength={120}
                          value={draft.pickup.name}
                          onChange={(event) => change(store, { pickup: { ...draft.pickup, name: event.currentTarget.value } })}
                        />
                      </label>
                      <label>
                        Data de retirada
                        <input
                          type="date"
                          required
                          value={draft.pickup.date}
                          onChange={(event) => change(store, { pickup: { ...draft.pickup, date: event.currentTarget.value } })}
                        />
                      </label>
                      <label>
                        Horário de retirada
                        <input
                          type="time"
                          required
                          value={draft.pickup.time}
                          onChange={(event) => change(store, { pickup: { ...draft.pickup, time: event.currentTarget.value } })}
                        />
                      </label>
                    </fieldset>
                  )}
                  {demo && showDelivery && draft.coupon === "FRETEDEMO" && (
                    <p className="sp-cart-note">Frete grátis com o cupom de teste.</p>
                  )}
                  {showDelivery && (
                    <p className="sp-cart-note">
                      {demo
                        ? "Entrega de teste · " +
                          money(demoShippingCents) +
                          " · previsão de 2 a 4 dias úteis"
                        : "Combine com a loja o prazo e eventual custo de entrega."}
                    </p>
                  )}
                </>
              )}
            </section>
          );
        })}
        {demo && (
          <section className="sp-cart-checkout-panel" aria-label="Descontos">
            <h2>Descontos</h2>
            <CouponInput
              label="Cupom StorePromo"
              valid={[demoPlatformCoupon]}
              applied={platformCoupon}
              onChange={setPlatformCoupon}
            />
            <label className="sp-checkout-choice">
              <input
                type="checkbox"
                checked={usePoints && breakdown.pointsBalance > 0}
                disabled={!breakdown.pointsBalance}
                onChange={(event) => setUsePoints(event.currentTarget.checked)}
              />
              Usar pontos de teste ({breakdown.pointsBalance})
            </label>
          </section>
        )}
        <section className="sp-cart-checkout-panel" aria-label="Pagamento">
          <h2>
            <CreditCard size={18} aria-hidden="true" /> Pagamento
          </h2>
          {demo ? (
            <fieldset className="sp-checkout-payment">
              <legend className="sr-only">Método de pagamento de teste</legend>
              {(["Pix", "Cartão"] as const).map((method) => (
                <label className="sp-checkout-choice" key={method}>
                  <input
                    type="radio"
                    name="demo-pay"
                    checked={payment === method}
                    onChange={() => setPayment(method)}
                  />
                  {method} de teste
                </label>
              ))}
            </fieldset>
          ) : (
            <p>Pix ou cartão em uma parcela no Mercado Pago.</p>
          )}
        </section>
        <section className="sp-cart-checkout-panel" aria-label="Detalhes do pagamento">
          <h2>Detalhes do pagamento</h2>
          <dl className="sp-checkout-breakdown">
            <div>
              <dt>Total dos produtos</dt>
              <dd>{money(breakdown.products)}</dd>
            </div>
            <div>
              <dt>Frete{!demo && " neste pagamento"}</dt>
              <dd>{money(breakdown.shipping)}</dd>
            </div>
            {breakdown.couponDiscount > 0 && (
              <div>
                <dt>Cupons</dt>
                <dd>− {money(breakdown.couponDiscount)}</dd>
              </div>
            )}
            {breakdown.pointsUsed > 0 && (
              <div>
                <dt>Pontos</dt>
                <dd>− {money(breakdown.pointsUsed)}</dd>
              </div>
            )}
            <div className="sp-checkout-total">
              <dt>Total</dt>
              <dd>{money(breakdown.total)}</dd>
            </div>
          </dl>
        </section>
        {message && (
          <p className="sp-message" role="alert">
            {message}
          </p>
        )}
        {needsProfile && (
          <Link to="/conta" search={{ cadastro: "endereco" }} className="sp-shop-link">
            Abrir Minha conta
          </Link>
        )}
        <footer className="sp-cart-summary sp-checkout-submit" aria-label="Finalizar compra">
          <div className="sp-cart-summary-price">
            <small>Total</small>
            <strong aria-live="polite">{money(breakdown.total)}</strong>
          </div>
          <button
            type="submit"
            className="sp-button sp-purchase-action"
            disabled={busy || (deliveryRequired && profile.isPending) || (!demo && !selected)}
          >
            {busy ? "Processando…" : demo ? "Fazer pedido de teste" : "Ir para o pagamento"}
          </button>
        </footer>
      </form>
    </MarketToolPage>
  );
}

function FulfillmentSelect({
  label,
  availability,
  value,
  onChange,
}: {
  label: string;
  availability: FulfillmentAvailability;
  value: FulfillmentMethod;
  onChange: (method: FulfillmentMethod) => void;
}) {
  return (
    <label>
      <span><Truck size={16} aria-hidden="true" /> {label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.currentTarget.value === "delivery" ? "delivery" : "pickup")}
      >
        {availability.pickup && <option value="pickup">Retirar na loja</option>}
        {availability.delivery && <option value="delivery">Receber no endereço</option>}
      </select>
    </label>
  );
}

function CouponInput({
  label,
  valid,
  applied,
  onChange,
}: {
  label: string;
  valid: readonly string[];
  applied: string;
  onChange: (value: string) => void;
}) {
  const [code, setCode] = useState(applied);
  const [error, setError] = useState(false);
  function apply() {
    const normalized = code.trim().toUpperCase();
    if (!valid.includes(normalized)) {
      setError(true);
      return;
    }
    onChange(normalized);
    setCode(normalized);
    setError(false);
  }
  return (
    <div className="sp-checkout-coupon">
      <label>
        {label}
        <input
          value={code}
          onChange={(event) => {
            setCode(event.currentTarget.value);
            setError(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              apply();
            }
          }}
          maxLength={20}
          autoComplete="off"
          disabled={Boolean(applied)}
        />
      </label>
      {applied ? (
        <button
          type="button"
          className="sp-cart-text-action"
          onClick={() => {
            onChange("");
            setCode("");
          }}
        >
          Remover
        </button>
      ) : (
        <button type="button" className="sp-cart-text-action" onClick={apply}>
          Aplicar
        </button>
      )}
      <small>{applied ? "Cupom aplicado." : "Teste: " + valid.join(" ou ")}</small>
      {error && <small role="alert">Código de teste inválido.</small>}
    </div>
  );
}
