import { useQuery } from "@tanstack/react-query";
import { buyerAddressSchema, type OrderAddress } from "./storepromo-order";
import { demo, storepromoClient } from "./storepromo";

export type BuyerProfileDetails = OrderAddress;
export const demoBuyerId = "demo-buyer";
export const exampleBuyer: BuyerProfileDetails = {
  full_name: "Marina de Exemplo",
  postal_code: "25620001",
  street: "Rua de Exemplo",
  street_number: "120",
  address_complement: null,
  neighborhood: "Centro",
  city: "Petrópolis",
  state: "RJ",
};

const demoProfileKey = "storepromo:demo-buyer-profile";
const dbFields =
  "full_name,postal_code,street,street_number,address_complement,neighborhood,city,state";

export function showPostalCode(value: string) {
  return value.slice(0, 5) + "-" + value.slice(5);
}

export function readBuyerProfileForm(fields: FormData) {
  return buyerAddressSchema.safeParse(Object.fromEntries(fields));
}

export function buyerProfileKey(buyerId: string | null) {
  return ["storepromo", "buyer-profile", buyerId] as const;
}

export function useBuyerProfile(buyerId: string | null) {
  return useQuery({
    queryKey: buyerProfileKey(buyerId),
    enabled: Boolean(buyerId),
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      if (demo) {
        const stored = sessionStorage.getItem(demoProfileKey);
        if (!stored) return null;
        const parsed = buyerAddressSchema.safeParse(JSON.parse(stored));
        return parsed.success ? parsed.data : null;
      }
      if (!buyerId) return null;
      const { data, error } = await storepromoClient()
        .from("storepromo_buyer_profiles")
        .select(dbFields)
        .eq("user_id", buyerId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export async function saveBuyerProfile(details: BuyerProfileDetails) {
  if (demo) {
    sessionStorage.setItem(demoProfileKey, JSON.stringify(details));
    return details;
  }
  const { data, error } = await storepromoClient()
    .from("storepromo_buyer_profiles")
    .upsert(details, { onConflict: "user_id" })
    .select(dbFields)
    .single();
  if (error) throw error;
  return data;
}

export function buyerProfileNeedsMigration(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "42P01" || error.code === "PGRST205")
  );
}
