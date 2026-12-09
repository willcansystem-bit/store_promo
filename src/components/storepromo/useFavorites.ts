import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { demo, storepromoClient } from "@/lib/storepromo";
import { demoBuyerId } from "@/lib/storepromo-buyer";
import { useDemoSignedOut, useMarketSession } from "./AccountAccess";

const favoriteTables = {
  store: "storepromo_store_favorites",
  product: "storepromo_product_favorites",
} as const;

function readDemoFavorites(key: string): string[] {
  const stored = localStorage.getItem(key);
  const values: unknown = stored ? JSON.parse(stored) : [];
  return Array.isArray(values) ? values.filter((value): value is string => typeof value === "string") : [];
}

function updateFavorites(ids: string[], id: string, saved: boolean) {
  const remaining = ids.filter((favoriteId) => favoriteId !== id);
  return saved ? [id, ...remaining] : remaining;
}

export function useFavorites(kind: keyof typeof favoriteTables) {
  const session = useMarketSession({ enabled: !demo, handleCallback: false });
  const demoSignedOut = useDemoSignedOut();
  const viewerId = demo
    ? (demoSignedOut ? null : demoBuyerId)
    : (session.status === "ready" ? session.user?.id ?? null : null);
  const queryKey = ["storepromo", kind + "-favorites", viewerId] as const;
  const demoKey = "storepromo:demo-" + kind + "-favorites";
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey,
    enabled: viewerId !== null,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      if (!viewerId) return [];
      if (demo) return readDemoFavorites(demoKey);
      const { data, error } = await storepromoClient()
        .from(favoriteTables[kind])
        .select("*")
        .eq("user_id", viewerId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((row) => "product_id" in row ? row.product_id : row.store_id);
    },
  });
  const mutation = useMutation({
    mutationFn: async ({ id, saved }: { id: string; saved: boolean }) => {
      if (!viewerId) throw new Error("Entre para salvar seus favoritos.");
      if (demo) {
        localStorage.setItem(demoKey, JSON.stringify(updateFavorites(readDemoFavorites(demoKey), id, saved)));
        return;
      }
      const db = storepromoClient();
      if (kind === "product") {
        const favorites = db.from("storepromo_product_favorites");
        const { error } = saved
          ? await favorites.upsert({ product_id: id }, { onConflict: "user_id,product_id", ignoreDuplicates: true })
          : await favorites.delete().eq("user_id", viewerId).eq("product_id", id);
        if (error) throw error;
        return;
      }

      const favorites = db.from("storepromo_store_favorites");
      const { error } = saved
        ? await favorites.upsert({ store_id: id }, { onConflict: "user_id,store_id", ignoreDuplicates: true })
        : await favorites.delete().eq("user_id", viewerId).eq("store_id", id);
      if (error) throw error;
    },
    onSuccess: (_, { id, saved }) => {
      queryClient.setQueryData<string[]>(queryKey, (ids) => updateFavorites(ids ?? [], id, saved));
    },
    onSettled: () => {
      if (!demo) void queryClient.invalidateQueries({ queryKey });
    },
  });
  return { viewerId, sessionLoading: !demo && session.status === "loading", query, mutation };
}
