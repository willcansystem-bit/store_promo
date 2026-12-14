import { useQuery } from "@tanstack/react-query";
import { demo, storepromoClient } from "./storepromo";
import type { PickupDetails, OrderAddress } from "./storepromo-order";

const mobile = import.meta.env.MODE === "mobile";
const supabaseUrl = import.meta.env["VITE_STOREPROMO_SUPABASE_URL"]?.trim().replace(/\/$/, "");
export const checkoutConfigured = !mobile || Boolean(supabaseUrl && !demo);
export const checkoutEndpoint = mobile && supabaseUrl
  ? supabaseUrl + "/functions/v1/storepromo-checkout"
  : "/api/storepromo/checkout";

export async function checkoutAccessToken() {
  const { data, error } = await storepromoClient().auth.getSession();
  if (error) throw error;
  return data.session?.access_token;
}

export async function requestProductPayment(details: {
  storeId: string;
  items: { product: string; variant: string | null; quantity: number; method: "pickup" | "delivery" }[];
  address?: OrderAddress | undefined;
  pickup?: PickupDetails | undefined;
  note?: string;
} | {
  storeId: string;
  productId: string;
  variantId: string | null;
  quantity: number;
  fulfillment: { method: "delivery"; address: OrderAddress } | { method: "pickup"; pickup: PickupDetails };
  note?: string;
}) {
  const token = await checkoutAccessToken();
  if (!token) return { code: "login_required" };
  const reply = await fetch(checkoutEndpoint, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(details),
  });
  if (reply.status === 401) return { code: "login_required" };
  const result: { url?: string; error?: string; code?: string } = await reply.json();
  return reply.ok ? result : { ...result, url: undefined };
}

export function useCheckoutStore(enabled: boolean) {
  return useQuery({
    queryKey: ["storepromo", "checkout-store"],
    enabled: enabled && !demo && checkoutConfigured,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const result = await fetch(checkoutEndpoint);
      if (!result.ok) throw new Error("Checkout indisponível");
      const config: { storeId: string | null } = await result.json();
      return config.storeId;
    },
  }).data;
}

const returnKey = "storepromo:checkout-product";

export function rememberCheckoutProduct(slug: string, productId: string) {
  try {
    sessionStorage.setItem(returnKey, JSON.stringify({ slug, productId }));
  } catch {
    // A conta e o catálogo continuam acessíveis sem armazenamento da sessão.
  }
}

export function readCheckoutProduct(): { slug: string; productId: string } | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(returnKey) ?? "null");
    return typeof value?.slug === "string" &&
      /^[a-z0-9-]+$/.test(value.slug) &&
      typeof value.productId === "string" &&
      /^[a-z0-9-]+$/i.test(value.productId)
      ? { slug: value.slug, productId: value.productId }
      : null;
  } catch {
    return null;
  }
}

export function clearCheckoutProduct() {
  try {
    sessionStorage.removeItem(returnKey);
  } catch {
    // O link pode ser seguido mesmo se o armazenamento estiver indisponível.
  }
}
