import { useQuery } from "@tanstack/react-query";
import { demo, storepromoClient } from "@/lib/storepromo";
import { demoOrdersKey, readDemoOrders } from "@/lib/storepromo-demo-orders";

export function useSoldCounts(productIds: readonly string[]) {
  const idList = [...new Set(productIds)].sort();
  const local = useQuery({
    queryKey: demoOrdersKey,
    queryFn: readDemoOrders,
    enabled: demo,
    retry: false,
  });
  const live = useQuery({
    queryKey: ["storepromo", "product-sold", idList],
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_product_sold_counts", {
        p_product_ids: idList,
      });
      if (error) throw error;
      return data;
    },
    enabled: !demo && idList.length > 0,
    refetchInterval: 30_000,
    retry: false,
  });
  if (!demo)
    return new Map(live.data?.map(({ product_id, sold_count }) => [product_id, sold_count]));
  const counts = new Map(idList.map((id) => [id, 0]));
  for (const order of local.data ?? []) {
    const items = order.items ?? (order.productId ? [{ productId: order.productId, quantity: order.quantity }] : []);
    for (const { productId, quantity } of items) {
      if (counts.has(productId)) counts.set(productId, (counts.get(productId) ?? 0) + quantity);
    }
  }
  return counts;
}
