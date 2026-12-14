import { z } from "zod";
import { brazilianStates } from "./storepromo-address.ts";

export const buyerAddressSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  postal_code: z
    .string()
    .trim()
    .regex(/^[0-9]{5}-?[0-9]{3}$/)
    .transform((value) => value.replace("-", "")),
  street: z.string().trim().min(1).max(140),
  street_number: z.string().trim().min(1).max(20),
  address_complement: z
    .string()
    .trim()
    .max(100)
    .nullable()
    .transform((value) => value || null),
  neighborhood: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(100),
  state: z.enum(brazilianStates),
});

export type OrderAddress = z.infer<typeof buyerAddressSchema>;
export type FulfillmentMethod = "pickup" | "delivery";
export type FulfillmentStatus = "preparing" | "ready" | "shipped" | "picked_up" | "delivered";

export const orderStatuses: Record<string, string> = {
  pending: "Aguardando pagamento",
  paid: "Pagamento confirmado",
  canceled: "Pagamento cancelado",
  expired: "Prazo de pagamento encerrado",
  refunded: "Pagamento reembolsado",
  review: "Pagamento em revisão",
};

export const fulfillmentLabels: Record<FulfillmentStatus, string> = {
  preparing: "Preparando",
  ready: "Pronto para retirada",
  shipped: "A caminho",
  picked_up: "Retirado",
  delivered: "Entregue",
};

export const fulfillmentSteps: Record<FulfillmentMethod, readonly FulfillmentStatus[]> = {
  pickup: ["preparing", "ready", "picked_up"],
  delivery: ["preparing", "shipped", "delivered"],
};

export const pickupDetailsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
});

export type PickupDetails = z.infer<typeof pickupDetailsSchema>;

export function pickupSummary(details: PickupDetails) {
  return "Retirada sugerida em " + details.date.split("-").reverse().join("/") +
    " às " + details.time + " (Brasília) · Quem vai retirar: " + details.name;
}

export type OrderTracking = {
  payment_group?: string | null;
  payment_total_cents?: number | null;
  pickup_details?: PickupDetails | null;
  fulfillment_method: FulfillmentMethod | null;
  fulfillment_status: FulfillmentStatus | null;
  fulfillment_updated_at: string | null;
  delivery_address: OrderAddress | null;
};

export type ProductThread = {
  id: string;
  buyer_id: string;
  store_id: string;
  product_id: string;
  store_name: string;
  product_name: string;
  updated_at: string;
};

export type ProductMessage = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export type SellerOrder = OrderTracking & {
  id: string;
  buyer_note: string | null;
  buyer_id: string | null;
  store_id: string;
  store_name: string;
  item_name: string;
  quantity: number;
  total_cents: number;
  status: string;
  created_at: string;
};
