import { useQuery } from "@tanstack/react-query";
import { demo } from "./storepromo";

export const checkoutEndpoint = "/api/storepromo/checkout";

export function useCheckoutStore(enabled: boolean) {
  return useQuery({
    queryKey: ["storepromo", "checkout-store"],
    enabled: enabled && !demo,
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
