import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { brazilianStates } from "./storepromo-address";
import { demo, storepromoClient } from "./storepromo";

const profile = z.object({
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

export type BuyerProfileDetails = z.infer<typeof profile>;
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
  return profile.safeParse(Object.fromEntries(fields));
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
        const parsed = profile.safeParse(JSON.parse(stored));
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
