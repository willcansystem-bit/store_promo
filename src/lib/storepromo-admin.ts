import { useQuery } from "@tanstack/react-query";
import { storepromoClient } from "./storepromo";

export type AdminRole = "owner" | "operations" | "analyst";

export const roleLabels: Record<AdminRole, string> = {
  owner: "Administrador principal",
  operations: "Operações",
  analyst: "Analista",
};

export function useStoreAdminRole(userId: string) {
  return useQuery({
    queryKey: ["storepromo", "admin-access", userId],
    enabled: Boolean(userId),
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_admin_role");
      if (error) throw error;
      return data;
    },
  });
}

export function isMissingAdminSchema(error: unknown) {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === "PGRST202"
  );
}

export type AdminMetrics = {
  total_stores: number;
  pending_stores: number;
  approved_stores: number;
  suspended_stores: number;
  stores_without_products: number;
  published_products: number;
  out_of_stock_products: number;
  oldest_pending_at: string | null;
};

export type PlatformSettings = {
  default_commission_bps: number;
  revision: number;
};

export type AdminStoreSettings = PlatformSettings & {
  commission_bps: number | null;
  internal_note: string;
};

export type AdminMember = {
  user_id: string;
  email: string;
  role: AdminRole;
};
