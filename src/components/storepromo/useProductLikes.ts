import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { storepromoClient, type ProductLike } from "@/lib/storepromo";

export function useProductLikes(productIds: string[], viewerId: string | null, enabled: boolean) {
  const ids = [...productIds].sort();
  const queryKey = ["storepromo", "product-likes", viewerId, ids] as const;
  const client = useQueryClient();
  const query = useQuery({
    queryKey,
    enabled: enabled && ids.length > 0,
    retry: false,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_product_like_counts", { p_product_ids: ids });
      if (error) throw error;
      return data;
    },
  });
  const mutation = useMutation({
    mutationFn: async ({ id, liked }: { id: string; liked: boolean }) => {
      if (!viewerId) throw new Error("Entre para curtir o produto.");
      const { data, error } = await storepromoClient().rpc("storepromo_set_product_like", {
        p_product_id: id, p_liked: liked,
      }).single();
      if (error) throw error;
      return data;
    },
    onSuccess: (saved) => {
      client.setQueryData<ProductLike[]>(queryKey, (current) => [
        ...(current ?? []).filter((like) => like.product_id !== saved.product_id),
        saved,
      ]);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey });
    },
  });
  return { query, mutation };
}
