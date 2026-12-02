import { createFileRoute, Link } from "@tanstack/react-router";
import { Access } from "@/components/giro/Access";
import { PageHeader } from "@/components/giro/AppShell";
import { OccurrenceQueue } from "@/components/giro/OccurrenceQueue";
import { OccurrenceReviewers } from "@/components/giro/OccurrenceReviewers";
import { SendOccurrence } from "@/components/giro/SendOccurrence";
import { MyOccurrences } from "@/components/giro/MyOccurrences";
import { useOccurrenceSummary } from "@/lib/occurrences";

export const Route = createFileRoute("/ocorrencias")({
  validateSearch: (search): { aba?: "revisar" | "responsaveis" | "meus-envios" } => {
    const aba = search["aba"];
    return aba === "revisar" || aba === "responsaveis" || aba === "meus-envios" ? { aba } : {};
  },
  head: () => ({ meta: [{ title: "Ocorrências — Giro+" }] }),
  component: () => (
    <>
      <PageHeader title="Ocorrências" />
      <Access>
        <OccurrencePage />
      </Access>
    </>
  ),
});

function OccurrencePage() {
  const { aba } = Route.useSearch();
  const summary = useOccurrenceSummary();
  if (summary.isPending) return <p className="p-4">Carregando ocorrências…</p>;
  if (!summary.data && summary.isError) {
    const code = (summary.error as { code?: string } | null)?.code;
    return (
      <div className="space-y-2 p-4" role="alert">
        <p>
          {code === "PGRST202"
            ? "O envio de ocorrências será liberado após a configuração do Supabase."
            : "Não foi possível acessar as ocorrências."}
        </p>
        <button className="text-primary" onClick={() => summary.refetch()}>
          Tentar novamente
        </button>
      </div>
    );
  }
  const tabClass =
    "rounded-full border px-3 py-2 text-sm aria-[current=page]:border-primary aria-[current=page]:text-primary";
  return (
    <>
      {(summary.data?.can_review || summary.data?.feedback) && (
        <nav className="flex flex-wrap gap-2 px-4 pt-4" aria-label="Ocorrências">
          <Link
            to="/ocorrencias"
            search={{}}
            aria-current={aba === undefined ? "page" : undefined}
            className={tabClass}
          >
            Enviar
          </Link>
          {summary.data?.feedback && (
            <Link
              to="/ocorrencias"
              search={{ aba: "meus-envios" }}
              aria-current={aba === "meus-envios" ? "page" : undefined}
              className={tabClass}
            >
              Meus envios
            </Link>
          )}
          {summary.data?.can_review && (
            <Link
              to="/ocorrencias"
              search={{ aba: "revisar" }}
              aria-current={aba === "revisar" ? "page" : undefined}
              className={tabClass}
            >
              Revisar{summary.data.pending ? ` (${summary.data.pending})` : ""}
            </Link>
          )}
          {summary.data?.admin && (
            <Link
              to="/ocorrencias"
              search={{ aba: "responsaveis" }}
              aria-current={aba === "responsaveis" ? "page" : undefined}
              className={tabClass}
            >
              Responsáveis
            </Link>
          )}
        </nav>
      )}
      {aba === "meus-envios" ? (
        summary.data?.feedback ? (
          <MyOccurrences />
        ) : (
          <p className="p-4">O histórico de envios ainda está em implantação.</p>
        )
      ) : aba === "revisar" && summary.data?.can_review ? (
        <OccurrenceQueue feedback={Boolean(summary.data.feedback)} />
      ) : aba === "responsaveis" && summary.data?.admin ? (
        <OccurrenceReviewers />
      ) : aba ? (
        <p role="alert" className="p-4">
          Acesso restrito aos responsáveis.
        </p>
      ) : (
        <SendOccurrence />
      )}
    </>
  );
}
