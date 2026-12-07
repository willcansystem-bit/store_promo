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
