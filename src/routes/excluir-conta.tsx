import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMarketSession } from "@/components/storepromo/AccountAccess";
import { MarketFrame } from "@/components/storepromo/MarketFrame";
import { demo, storepromoClient } from "@/lib/storepromo";

export const Route = createFileRoute("/excluir-conta")({
  head: () => ({ meta: [{ title: "Excluir conta | StorePromo" }] }),
  component: AccountDeletionPage,
});

function AccountDeletionPage() {
  const session = useMarketSession({ enabled: !demo });
  const user = session.status === "ready" ? session.user : null;

  return (
    <MarketFrame>
      <main className="sp-container sp-seller">
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>Excluir conta do StorePromo</h1>
          <p>Solicite a exclusão da sua conta e dos dados associados. Ao enviar o pedido, a conta continua ativa até a solicitação ser processada.</p>
          {demo ? (
            <p>A solicitação está disponível no ambiente conectado.</p>
          ) : session.status === "loading" ? (
            <p role="status">Verificando a sessão…</p>
          ) : user ? (
            <DeletionRequest key={user.id} userId={user.id} />
          ) : (
            <>
              <p>Entre em Minha conta e abra a opção de solicitar exclusão.</p>
              <Link to="/conta" className="sp-outline">Ir para Minha conta</Link>
            </>
          )}
          <Link to="/privacidade" className="sp-shop-link">Privacidade no StorePromo</Link>
        </section>
      </main>
    </MarketFrame>
  );
}

function DeletionRequest({ userId }: { userId: string }) {
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();
  const queryKey = ["storepromo", "account-deletion-request", userId] as const;
  const request = useQuery({
    queryKey,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .from("storepromo_account_deletion_requests")
        .select("requested_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data?.requested_at ?? null;
    },
  });
  const createRequest = useMutation({
    mutationFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_request_account_deletion");
      if (error || !data) throw error ?? new Error("Solicitação sem confirmação.");
      return data;
    },
    onSuccess: (date) => {
      queryClient.setQueryData(queryKey, date);
      setConfirming(false);
    },
  });

  if (request.isPending) return <p role="status">Consultando solicitações…</p>;
  if (request.isError) {
    return (
      <div className="grid gap-2">
        <p role="alert">Não foi possível consultar a solicitação.</p>
        <button type="button" className="sp-outline" onClick={() => void request.refetch()}>Tentar novamente</button>
      </div>
    );
  }
  if (request.data) return <p role="status">Sua solicitação de exclusão foi registrada e aguarda processamento.</p>;

  return confirming ? (
    <div className="grid gap-2">
      <p>Confirme o envio da solicitação de exclusão desta conta.</p>
      <button type="button" className="sp-outline" disabled={createRequest.isPending}
        onClick={() => createRequest.mutate()}>
        {createRequest.isPending ? "Enviando…" : "Confirmar solicitação"}
      </button>
      <button type="button" className="sp-outline" disabled={createRequest.isPending}
        onClick={() => { setConfirming(false); createRequest.reset(); }}>
        Cancelar
      </button>
      {createRequest.isError && <p role="alert">Não foi possível registrar a solicitação. Tente novamente.</p>}
    </div>
  ) : (
    <button type="button" className="sp-outline" onClick={() => setConfirming(true)}>
      Solicitar exclusão
    </button>
  );
}
