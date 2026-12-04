import { useQuery } from "@tanstack/react-query";
import type { AdminMetrics } from "@/lib/storepromo-admin";
import { storepromoClient } from "@/lib/storepromo";

const numberFormat = new Intl.NumberFormat("pt-BR");
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });

export function AdminOverview({ onReview }: { onReview?: (() => void) | undefined }) {
  const result = useQuery({
    queryKey: ["storepromo", "admin-metrics"],
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_admin_metrics").single();
      if (error) throw error;
      return data;
    },
  });

  if (result.isPending) return <p role="status">Carregando indicadores…</p>;
  if (result.isError) {
    return (
      <p role="alert">
        Não foi possível carregar os indicadores.{" "}
        <button type="button" onClick={() => void result.refetch()}>
          Tentar novamente
        </button>
      </p>
    );
  }
  return <AdminIndicators metrics={result.data} onReview={onReview} />;
}

export function AdminIndicators({
  metrics,
  onReview,
}: {
  metrics: AdminMetrics;
  onReview?: (() => void) | undefined;
}) {
  const indicators = [
    { name: "Lojas cadastradas", value: metrics.total_stores },
    { name: "Lojas aprovadas", value: metrics.approved_stores },
    { name: "Lojas suspensas", value: metrics.suspended_stores },
    { name: "Produtos na vitrine", value: metrics.published_products },
    { name: "Aprovadas sem produtos publicados", value: metrics.stores_without_products },
    { name: "Produtos publicados sem estoque", value: metrics.out_of_stock_products },
  ];

  return (
    <section className="space-y-4" aria-label="Indicadores do marketplace">
      <h2>Visão geral</h2>
      <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4">
        <strong>
          {numberFormat.format(metrics.pending_stores)}{" "}
          {metrics.pending_stores === 1 ? "loja aguardando revisão" : "lojas aguardando revisão"}
        </strong>
        {metrics.oldest_pending_at && (
          <p className="mt-1">
            Cadastro pendente mais antigo de{" "}
            {dateFormat.format(new Date(metrics.oldest_pending_at))}.
          </p>
        )}
        {metrics.pending_stores > 0 && onReview && (
          <button className="sp-outline mt-3" type="button" onClick={onReview}>
            Abrir fila de aprovação
          </button>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {indicators.map(({ name, value }) => (
          <div key={name} className="flex flex-col rounded-2xl border border-border bg-card/60 p-3">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="order-first text-xl font-bold tabular-nums">
              {numberFormat.format(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
