import { pickupSummary } from "@/lib/storepromo-order";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { brl, storepromoClient } from "@/lib/storepromo";
import {
  fulfillmentLabels,
  fulfillmentSteps,
  type FulfillmentStatus,
  type SellerOrder,
} from "@/lib/storepromo-order";
import { BuyerAddress } from "./BuyerProfile";

const actions: Partial<Record<FulfillmentStatus, string>> = {
  ready: "Marcar pronto para retirada",
  shipped: "Marcar como enviado",
  picked_up: "Confirmar retirada",
  delivered: "Confirmar entrega",
};

export function SellerOrders({ storeId }: { storeId: string }) {
  const cache = useQueryClient();
  const key = ["storepromo", "seller-orders", storeId];
  const query = useQuery({
    queryKey: key,
    retry: false,
    refetchInterval: 15_000,
    queryFn: async () => {
      const fields =
        "id,item_name,quantity,total_cents,fulfillment_method,fulfillment_status,delivery_address";
      const orders = (selection: string) =>
        storepromoClient()
          .from("storepromo_checkout_orders")
          .select(selection)
          .eq("store_id", storeId)
          .eq("status", "paid")
          .order("created_at", { ascending: false })
          .limit(30)
          .overrideTypes<SellerOrder[], { merge: false }>();
      let result = await orders(fields + ",buyer_note,pickup_details,payment_group,payment_total_cents");
      if (result.error && ["42703", "PGRST204"].includes(result.error.code))
        result = await orders(fields + ",buyer_note,pickup_details");
      if (result.error && ["42703", "PGRST204"].includes(result.error.code))
        result = await orders(fields + ",buyer_note");
      if (result.error && ["42703", "PGRST204"].includes(result.error.code))
        result = await orders(fields);
      if (result.error) throw result.error;
      return result.data;
    },
  });
  useEffect(() => {
    const db = storepromoClient();
    if (typeof db.channel !== "function") return;
    const channel = db
      .channel("storepromo:seller-orders:" + storeId)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "storepromo_checkout_orders",
          filter: "store_id=eq." + storeId,
        },
        () => void cache.invalidateQueries({ queryKey: ["storepromo", "seller-orders", storeId] }),
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [cache, storeId]);
  const advance = useMutation({
    mutationFn: async ({
      id,
      from,
      to,
    }: {
      id: string;
      from: FulfillmentStatus;
      to: FulfillmentStatus;
    }) => {
      const { data, error } = await storepromoClient().rpc("storepromo_advance_fulfillment", {
        p_order: id,
        p_expected: from,
        p_next: to,
      });
      if (error || !data) throw new Error("O pedido mudou ou está indisponível.");
    },
    onSettled: () => void cache.invalidateQueries({ queryKey: key }),
  });

  return (
    <section className="grid gap-2 border-t pt-3" aria-label="Pedidos da loja">
      <h2>Pedidos da loja</h2>
      {query.isPending ? (
        <p role="status">Consultando pedidos…</p>
      ) : query.isError ? (
        <p role="alert">O acompanhamento de pedidos da loja está indisponível.</p>
      ) : query.data.length === 0 ? (
        <p>Sem pedidos pagos.</p>
      ) : (
        <ul className="sp-cart-list">
          {query.data.map((order) => {
            const from = order.fulfillment_status;
            const steps = order.fulfillment_method
              ? fulfillmentSteps[order.fulfillment_method]
              : null;
            const next = from && steps ? steps[steps.indexOf(from) + 1] : undefined;
            return (
              <li key={order.id} className="sp-cart-item">
                <strong>{order.item_name}</strong>
                <p>
                  {order.quantity} un. · {brl.format(order.total_cents / 100)}
                </p>
                {from && <p>{fulfillmentLabels[from]}</p>}
                {order.payment_group && order.payment_total_cents && (
                  <p>Compra conjunta {order.payment_group.slice(0, 8)} · Total {brl.format(order.payment_total_cents / 100)}</p>
                )}
                {order.pickup_details && <p>{pickupSummary(order.pickup_details)}</p>}
                {order.buyer_note && <p>Recado do comprador: {order.buyer_note}</p>}
                {order.delivery_address && <BuyerAddress profile={order.delivery_address} />}
                {from && next && (
                  <button
                    type="button"
                    className="sp-button w-fit"
                    disabled={advance.isPending}
                    onClick={() => advance.mutate({ id: order.id, from, to: next })}
                  >
                    {actions[next]}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {advance.isError && (
        <p role="alert">O pedido pode ter mudado. Confira a etapa e tente novamente.</p>
      )}
    </section>
  );
}
