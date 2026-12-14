import { checkCheckoutConfig } from "./storepromo-checkout-config.server.ts";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { pickupDetailsSchema, buyerAddressSchema, type OrderAddress, type OrderTracking } from "./storepromo-order.ts";
import {
  checkoutLink,
  createMercadoPagoOrder,
  fetchMercadoPagoOrder,
  providerOrderState,
  signedOrderId,
} from "./storepromo-mercadopago.server.ts";
import type { MercadoPagoOrder } from "./storepromo-mercadopago.server.ts";

const checkoutPath = "/api/storepromo/checkout";
const webhookPath = "/api/storepromo/mercadopago/webhook";
const uuid = z.uuid();
const cartInput = z.object({
  storeId: uuid,
  items: z.array(z.object({
    product: uuid, variant: uuid.nullable(),
    quantity: z.number().int().min(1).max(20),
    method: z.enum(["pickup", "delivery"]),
  })).min(2).max(20),
  pickup: pickupDetailsSchema.optional(),
  address: buyerAddressSchema.optional(),
  note: z.string().trim().max(300).optional(),
}).refine(({ items, pickup, address }) =>
  items.some(item => item.method === "pickup") === Boolean(pickup) &&
  items.some(item => item.method === "delivery") === Boolean(address)
);
const checkoutInput = z.object({
  productId: uuid,
  storeId: uuid,
  variantId: uuid.nullable(),
  quantity: z.number().int().min(1).max(20),
  note: z.string().trim().max(300).optional(),
  fulfillment: z.discriminatedUnion("method", [
    z.object({ method: z.literal("pickup"), pickup: pickupDetailsSchema }),
    z.object({ method: z.literal("delivery"), address: buyerAddressSchema.optional() }),
  ]).optional(),
});

type Order = OrderTracking & {
  id: string;
  store_id: string;
  buyer_id: string | null;
  store_name: string;
  item_name: string;
  quantity: number;
  unit_price_cents: number;
  total_cents: number;
  status: string;
  recipient_id: string;
  provider_order_id: string | null;
  checkout_url: string | null;
  created_at: string;
  expires_at: string;
  buyer_note?: string | null;
};
type Database = {
  public: {
    Tables: {
      storepromo_buyer_profiles: { Row: OrderAddress & { user_id: string }; Insert: never; Update: never; Relationships: [] };
      storepromo_checkout_orders: { Row: Order; Insert: never; Update: never; Relationships: [] };
    };
    Views: Record<never, never>;
    Functions: {
      storepromo_reserve_checkout: {
        Args: {
          p_buyer: string;
          p_store: string;
          p_product: string;
          p_variant: string | null;
          p_quantity: number;
          p_recipient: string;
        };
        Returns: Order[];
      };
      storepromo_reserve_checkout_order: {
        Args: Database["public"]["Functions"]["storepromo_reserve_checkout"]["Args"] & {
          p_method: "delivery";
          p_address: OrderAddress;
        };
        Returns: Order[];
      };
      storepromo_reserve_checkout_with_note: {
        Args: Database["public"]["Functions"]["storepromo_reserve_checkout"]["Args"] & {
          p_method: "pickup" | "delivery";
          p_address: OrderAddress | null;
          p_note: string;
        };
        Returns: Order[];
      };
      storepromo_reserve_pickup: {
        Args: Database["public"]["Functions"]["storepromo_reserve_checkout"]["Args"] & {
          p_name: string;
          p_date: string;
          p_time: string;
          p_note: string | null;
        };
        Returns: Order[];
      };
      storepromo_reserve_cart: {
        Args: {
          p_buyer: string;
          p_store: string;
          p_recipient: string;
          p_items: z.infer<typeof cartInput>["items"];
          p_address: OrderAddress | null;
          p_pickup: z.infer<typeof pickupDetailsSchema> | null;
          p_note: string | null;
        };
        Returns: Order[];
      };
      storepromo_sync_checkout: {
        Args: {
          p_order: string;
          p_provider: string;
          p_recipient: string;
          p_total: number;
          p_state: string;
          p_update: string;
          p_url: string | null;
        };
        Returns: boolean;
      };
    };
  };
};

type Config = NonNullable<ReturnType<typeof checkCheckoutConfig>["config"]> & { returnUrl?: string };
type Db = ReturnType<typeof createClient<Database>>;

function response(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

async function reconcile(db: Db, order: MercadoPagoOrder, config: Config, url: string | null) {
  if (order.user_id !== config.sellerId || !uuid.safeParse(order.external_reference).success)
    return false;
  const { data, error } = await db.rpc("storepromo_sync_checkout", {
    p_order: order.external_reference,
    p_provider: order.id,
    p_recipient: order.user_id,
    p_total: order.total_amount,
    p_state: providerOrderState(order),
    p_update: order.last_updated_date,
    p_url: url,
  });
  if (error) throw new Error("Checkout reconciliation " + error.code);
  return data;
}

async function startCheckout(request: Request, db: Db, config: Config, buyerId: string) {
  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && "items" in body) {
    const parsed = cartInput.safeParse(body);
    if (!parsed.success || parsed.data.storeId !== config.storeId)
      return response({ error: "Confira os produtos e as modalidades do carrinho." }, 400);
    const { items, address, pickup, note } = parsed.data;
    if (!address) {
      const profile = await db.from("storepromo_buyer_profiles").select("user_id").eq("user_id", buyerId).maybeSingle();
      if (profile.error) throw new Error("Checkout buyer profile " + profile.error.code);
      if (!profile.data) return response({ code: "buyer_profile_required", error: "Complete seu cadastro." }, 409);
    }
    const { data: lines, error } = await db.rpc("storepromo_reserve_cart", {
      p_buyer: buyerId, p_store: config.storeId, p_recipient: config.sellerId,
      p_items: items, p_address: address ?? null, p_pickup: pickup ?? null, p_note: note || null,
    });
    if (error) {
      if (["PGRST202", "42883"].includes(error.code))
        return response({ error: "Compra conjunta indisponível. Selecione um produto por vez no carrinho." }, 503);
      if (["22023", "23514", "P0002"].includes(error.code))
        return response({ error: error.code === "23514" ? error.message : "Confira os produtos e quantidades." }, 409);
      throw new Error("Cart reservation " + error.code);
    }
    const anchor = lines.find(line => line.payment_group === line.id);
    if (!anchor || lines.length !== items.length || lines.some(line => line.payment_group !== anchor.id))
      throw new Error("Incomplete cart reservation");
    return openPayment(db, config, {
      ...anchor, items: lines, total_cents: lines.reduce((sum, line) => sum + line.total_cents, 0),
    });
  }
  const input = checkoutInput.safeParse(body);
  if (!input.success || input.data.storeId !== config.storeId) {
    return response({ error: "Escolha um produto da loja habilitada para pagamento." }, 400);
  }
  const { productId, variantId, quantity, fulfillment, note } = input.data;
  const delivery = fulfillment?.method === "delivery";
  let address = delivery ? fulfillment.address : undefined;
  if (!address) {
    const fields = delivery
      ? "user_id,full_name,postal_code,street,street_number,address_complement,neighborhood,city,state"
      : "user_id";
    const { data: profile, error: profileError } = await db
      .from("storepromo_buyer_profiles")
      .select(fields)
      .eq("user_id", buyerId)
      .maybeSingle();
    if (profileError) throw new Error("Checkout buyer profile " + profileError.code);
    const savedAddress = buyerAddressSchema.safeParse(profile);
    if (!profile || (delivery && !savedAddress.success)) {
      return response({
        code: "buyer_profile_required",
        error: "Informe um endereço para continuar.",
      }, 409);
    }
    address = savedAddress.data;
  }

  const requestData = {
    p_buyer: buyerId,
    p_store: config.storeId,
    p_product: productId,
    p_variant: variantId,
    p_quantity: quantity,
    p_recipient: config.sellerId,
  };
  const pickup = fulfillment?.method === "pickup" ? fulfillment.pickup : undefined;
  const reservation = pickup
    ? db.rpc("storepromo_reserve_pickup", {
        ...requestData, p_name: pickup.name, p_date: pickup.date, p_time: pickup.time, p_note: note || null,
      })
    : note
    ? db.rpc("storepromo_reserve_checkout_with_note", {
        ...requestData, p_method: delivery ? "delivery" : "pickup",
        p_address: delivery ? address ?? null : null, p_note: note,
      })
    : delivery && address
      ? db.rpc("storepromo_reserve_checkout_order", {
          ...requestData, p_method: "delivery", p_address: address,
        })
      : db.rpc("storepromo_reserve_checkout", requestData);
  const { data: order, error } = await reservation.single();
  if (error) {
    if (pickup && ["PGRST202", "42883"].includes(error.code)) {
      return response({ error: "O agendamento de retirada ainda está indisponível nesta loja." }, 503);
    }
    if (note && ["PGRST202", "42883"].includes(error.code)) {
      return response({ error: "O recado no pedido ainda está indisponível. Você pode conversar com a loja em Mensagens." }, 503);
    }
    if (delivery && ["PGRST202", "42883"].includes(error.code)) {
      return response({ error: "A entrega online ainda está indisponível nesta loja." }, 503);
    }
    if (["22023", "23514", "P0002"].includes(error.code)) {
      return response(
        {
          error:
            error.code === "23514"
              ? error.message
              : "O produto ou a opção escolhida está indisponível.",
        },
        409,
      );
    }
    throw new Error("Checkout reservation " + error.code);
  }

  return openPayment(db, config, order);
}

async function openPayment(db: Db, config: Config, order: Order & { items?: Order[] }) {
  const savedLink = checkoutLink(order.checkout_url);
  if (savedLink) return response({ url: savedLink });
  if (Date.now() - Date.parse(order.created_at) >= 10 * 60_000) {
    return response(
      { error: "Há uma tentativa de pagamento em verificação. Confira seus pedidos." },
      409,
    );
  }

  const result = await createMercadoPagoOrder(config.token, config.returnUrl ?? config.origin + "/conta", order);
  const url = checkoutLink(result.checkout_url);
  if (
    !url ||
    result.external_reference !== order.id ||
    result.total_amount !== order.total_cents ||
    !(await reconcile(db, result, config, url))
  ) {
    throw new Error("Unexpected Mercado Pago checkout response");
  }
  if (providerOrderState(result) !== "pending") {
    return response(
      { error: "O status mudou. Consulte Meus pedidos para acompanhar a compra." },
      409,
    );
  }
  return response({ url });
}

async function listOrders(db: Db, buyerId: string) {
  const orderFields = "id,store_name,item_name,quantity,total_cents,status,created_at,expires_at,checkout_url";
  const history = (fields: string) => db.from("storepromo_checkout_orders").select(fields)
    .eq("buyer_id", buyerId).order("created_at", { ascending: false }).limit(20)
    .overrideTypes<Order[], { merge: false }>();
  const trackingFields = orderFields + ",fulfillment_method,fulfillment_status,fulfillment_updated_at,delivery_address";
  let result = await history(trackingFields + ",buyer_note,pickup_details,payment_group,payment_total_cents");
  if (result.error && ["42703", "PGRST204"].includes(result.error.code)) result = await history(trackingFields + ",buyer_note,pickup_details");
  if (result.error && ["42703", "PGRST204"].includes(result.error.code)) result = await history(trackingFields + ",buyer_note");
  if (result.error && ["42703", "PGRST204"].includes(result.error.code)) result = await history(trackingFields);
  if (result.error && ["42703", "PGRST204"].includes(result.error.code)) result = await history(orderFields);
  if (result.error) throw new Error("Checkout history " + result.error.code);
  const { data } = result;
  return response({
    orders: (data ?? []).map((order) => {
      const status =
        order.status === "pending" && Date.parse(order.expires_at) <= Date.now()
          ? "expired"
          : order.status;
      return {
        ...order,
        status,
        checkout_url: status === "pending" ? checkoutLink(order.checkout_url) : null,
      };
    }),
  });
}

export async function handleStorePromoCheckout(
  request: Request,
  path: string,
  config: Config | null = checkCheckoutConfig(process.env).config,
) {
  if (path !== checkoutPath && path !== webhookPath) return response({}, 404);
  const method = request.method;
  if (
    path === checkoutPath &&
    method === "GET" &&
    !new URL(request.url).searchParams.has("pedidos")
  ) {
    return response({ storeId: config?.storeId ?? null });
  }
  if (!config) return response({ error: "Pagamento online indisponível." }, 503);

  const db = createClient<Database>(config.supabaseUrl, config.databaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get("Authorization") === "Bearer " + config.databaseKey) {
          headers.delete("Authorization");
        }
        return fetch(input, {
          ...init,
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(5000),
        });
      },
    },
  });
  try {
    if (path === webhookPath) {
      if (method !== "POST") return response({}, 405);
      const id = signedOrderId(request, config.signingSecret);
      if (!id) return response({}, 401);
      const order = await fetchMercadoPagoOrder(config.token, id);
      if (order.id !== id) return response({}, 409);
      await reconcile(db, order, config, checkoutLink(order.checkout_url));
      return response({ received: true });
    }
    if (method !== "POST" && method !== "GET") return response({}, 405);
    const token = /^Bearer ([^\s]+)$/.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!token) return response({ error: "Entre para continuar." }, 401);
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return response({ error: "Entre novamente para continuar." }, 401);
    return method === "GET"
      ? await listOrders(db, data.user.id)
      : await startCheckout(request, db, config, data.user.id);
  } catch (error) {
    console.error("StorePromo checkout:", error instanceof Error ? error.name : "unknown");
    return response(
      { error: "Não foi possível concluir a consulta ao pagamento. Tente novamente." },
      503,
    );
  }
}
