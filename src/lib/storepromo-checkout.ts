import { useQuery } from "@tanstack/react-query";
import { demo, storepromoClient } from "./storepromo";
import type { OrderAddress } from "./storepromo-order";

const mobileApiOrigin = import.meta.env["VITE_STOREPROMO_API_ORIGIN"]?.trim().replace(/\/$/, "");
export const checkoutConfigured = import.meta.env.MODE !== "mobile" || Boolean(mobileApiOrigin);
export const checkoutEndpoint =
  (import.meta.env.MODE === "mobile" ? (mobileApiOrigin ?? "") : "") + "/api/storepromo/checkout";

export async function checkoutAccessToken() {
  const { data, error } = await storepromoClient().auth.getSession();
  if (error) throw error;
  return data.session?.access_token;
}

export async function requestProductPayment(details: {
  storeId: string;
  productId: string;
  variantId: string | null;
  quantity: number;
  fulfillment?: { method: "delivery"; address: OrderAddress };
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
