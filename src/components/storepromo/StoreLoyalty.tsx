import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { storepromoClient } from "@/lib/storepromo";
import type { Store } from "@/lib/storepromo";
import { formatLoyaltyRate } from "@/lib/storepromo-loyalty";

export function StoreLoyalty({ store, example }: { store: Store; example: boolean }) {
  const rate = useQuery({
    queryKey: ["storepromo", "loyalty-rate", store.id],
    enabled: !example,
    retry: false,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .from("storepromo_stores")
        .select("loyalty_earn_bps")
        .eq("id", store.id)
        .eq("status", "approved")
        .maybeSingle();
      if (error) throw error;
      return data?.loyalty_earn_bps ?? 0;
    },
  });

  const bps = example ? store.loyalty_earn_bps : rate.data;
  if (!bps) return null;

  return (
    <section aria-label="Clube de Fidelidade" className="grid gap-1 border-t pt-3">
      <h2>Clube de Fidelidade</h2>
      <p>
        Ganhe {formatLoyaltyRate(bps)} do valor pago pelos produtos em pontos para usar em outra
        compra nesta loja.
      </p>
      <Link to="/conta" className="sp-shop-link">
        Consultar meus pontos
      </Link>
    </section>
  );
}
