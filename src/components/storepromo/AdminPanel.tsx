import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { demo, storepromoClient } from "@/lib/storepromo";
import type { AdminStore } from "@/lib/storepromo";
import { EmailAccess, SignOutButton, useMarketSession } from "./AccountAccess";
import { MarketFrame } from "./MarketFrame";

const statuses = {
  pending: "Pendentes",
  approved: "Aprovadas",
  suspended: "Suspensas",
} as const;

const pageSize = 20;

export function AdminPanel() {
  return (
    <MarketFrame area="admin">
      <main className="sp-container sp-seller">
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>Administração</h1>
          {demo ? (
            <p>
              Área restrita. Conecte o Supabase de homologação e autorize uma conta administrativa
              para revisar as lojas.
            </p>
          ) : (
            <AdminSession />
          )}
        </section>
      </main>
    </MarketFrame>
  );
}

function AdminSession() {
  const session = useMarketSession();
  return session.status === "loading" ? (
    <p role="status">Carregando conta…</p>
  ) : session.status !== "ready" ? (
    <p role="alert">Não foi possível carregar a conta.</p>
  ) : session.user ? (
    <AdminGate key={session.user.id} userId={session.user.id} />
  ) : (
    <EmailAccess
      path="/admin"
      description="Entre com um e-mail autorizado para administrar o StorePromo."
    />
  );
}

function AdminGate({ userId }: { userId: string }) {
  const permission = useQuery({
    queryKey: ["storepromo", "admin-access", userId],
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_is_admin");
      if (error) throw error;
      return data;
    },
  });
  return (
    <>
      {permission.isFetching || permission.isPending ? (
        <p role="status">Verificando acesso administrativo…</p>
      ) : permission.isError ? (
        <p role="alert">
          Não foi possível verificar o acesso.{" "}
          <button type="button" onClick={() => void permission.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : permission.data ? (
        <ReviewQueue userId={userId} />
      ) : (
        <p role="alert">Sua conta não tem acesso à administração do StorePromo.</p>
      )}
      <SignOutButton />
    </>
  );
}

function ReviewQueue({ userId }: { userId: string }) {
  const [status, setStatus] = useState<AdminStore["status"]>("pending");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const cache = useQueryClient();
  const queueKey = ["storepromo", "admin-stores", userId];
  const stores = useQuery({
    queryKey: [...queueKey, status, page],
    gcTime: 0,
    queryFn: async () => {
      const start = page * pageSize;
      const { data, error } = await storepromoClient()
        .rpc("storepromo_admin_stores")
        .eq("status", status)
        .order("name")
        .order("id")
        .range(start, start + pageSize);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function review(store: AdminStore) {
    setBusy(true);
    setMessage("");
    const next = store.status === "approved" ? "suspended" : "approved";
    try {
      const { error } = await storepromoClient().rpc("storepromo_review_store", {
        p_store_id: store.id,
        p_expected_status: store.status,
        p_new_status: next,
      });
      if (error) throw error;
      setMessage(
        next === "approved"
          ? "Loja aprovada e visível na vitrine."
          : "Loja suspensa e removida da vitrine.",
      );
      setPage(0);
      void cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] });
    } catch {
      setMessage("Não foi possível confirmar a alteração. Confira o status atualizado da loja.");
    } finally {
      await cache.invalidateQueries({ queryKey: queueKey });
      setBusy(false);
    }
  }

  return (
    <section aria-label="Revisão de lojas">
      <h2>Revisão de lojas</h2>
      <div className="sp-filters" role="group" aria-label="Filtrar por status">
        {Object.entries(statuses).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === status}
            onClick={() => {
              setStatus(value as AdminStore["status"]);
              setPage(0);
              setMessage("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {message && (
        <p role="status" className="sp-message">
          {message}
        </p>
      )}
      {stores.isPending ? (
        <p role="status">Carregando lojas…</p>
      ) : stores.isError ? (
        <p role="alert">
          Não foi possível consultar as lojas.{" "}
          <button type="button" onClick={() => void stores.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <>
          {stores.data.length ? (
            <ul className="sp-product-list">
              {stores.data.slice(0, pageSize).map((store) => (
                <li key={store.id}>
                  <div>
                    <strong>{store.name}</strong>
                    <br />
                    <span>{store.neighborhood}</span>
                    <p>{store.description}</p>
                  </div>
                  <button
                    className="sp-outline"
                    type="button"
                    disabled={busy}
                    onClick={() => void review(store)}
                  >
                    {store.status === "approved"
                      ? "Suspender"
                      : store.status === "suspended"
                        ? "Reativar"
                        : "Aprovar"}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhuma loja com esse status.</p>
          )}
          {(page > 0 || stores.data.length > pageSize) && (
            <div className="sp-form-actions">
              <button
                className="sp-outline"
                type="button"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              <button
                className="sp-outline"
                type="button"
                disabled={stores.data.length <= pageSize}
                onClick={() => setPage(page + 1)}
              >
                Próxima
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
