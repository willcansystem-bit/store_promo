import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { demo, storepromoClient } from "@/lib/storepromo";
import type { AdminStore } from "@/lib/storepromo";
import type { AdminRole } from "@/lib/storepromo-admin";
import { isMissingAdminSchema, roleLabels, useStoreAdminRole } from "@/lib/storepromo-admin";
import { AdminOverview } from "./AdminOverview";
import { AdminLoyalty } from "./AdminLoyalty";
import { AdminStoreSettingsForm } from "./AdminSettings";
import { DemoAdmin } from "./DemoProfiles";
import { AdminProducts } from "./AdminProducts";
import { AdminTeam } from "./AdminTeam";
import { GoogleAccess, SignOutButton, useMarketSession } from "./AccountAccess";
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
          {demo ? <DemoAdmin /> : <AdminSession />}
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
    <GoogleAccess
      path="/admin"
      loginFailed={session.loginFailed}
      description="Use uma conta Google autorizada para administrar o StorePromo."
    />
  );
}

function AdminGate({ userId }: { userId: string }) {
  const permission = useStoreAdminRole(userId);
  return (
    <>
      {permission.isPending ? (
        <p role="status">Verificando acesso administrativo…</p>
      ) : permission.isError && isMissingAdminSchema(permission.error) ? (
        <section className="grid gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <h2>Ativação do painel pendente</h2>
          <p role="status">
            Sua conta Google está conectada. O painel será liberado quando a estrutura
            administrativa estiver instalada no Supabase e seu acesso estiver autorizado.
          </p>
          <button
            className="sp-outline w-fit"
            type="button"
            disabled={permission.isFetching}
            onClick={() => void permission.refetch()}
          >
            {permission.isFetching ? "Verificando acesso…" : "Verificar novamente"}
          </button>
        </section>
      ) : permission.isError ? (
        <p role="alert">
          Não foi possível verificar o acesso.{" "}
          <button type="button" onClick={() => void permission.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : permission.data ? (
        <AdminDashboard key={permission.data} role={permission.data} userId={userId} />
      ) : (
        <p role="alert">
          Sua conta Google está conectada. O acesso à administração do StorePromo precisa ser
          autorizado.
        </p>
      )}
      <SignOutButton />
    </>
  );
}

const sections = {
  overview: "Visão geral",
  stores: "Lojas",
  products: "Produtos",
  team: "Equipe",
};

type Section = keyof typeof sections;
const roleSections: Record<AdminRole, readonly Section[]> = {
  owner: ["overview", "stores", "products", "team"],
  operations: ["stores", "products"],
  analyst: ["overview"],
};

function AdminDashboard({ role, userId }: { role: AdminRole; userId: string }) {
  const allowed = roleSections[role];
  const [section, setSection] = useState<Section>(role === "operations" ? "stores" : "overview");
  return (
    <>
      <p className="text-sm">{roleLabels[role]}</p>
      {allowed.length > 1 && (
        <div className="sp-filters" role="group" aria-label="Seções da administração">
          {allowed.map((entry) => (
            <button
              key={entry}
              type="button"
              aria-pressed={entry === section}
              onClick={() => setSection(entry)}
            >
              {sections[entry]}
            </button>
          ))}
        </div>
      )}
      {section === "overview" && (
        <AdminOverview onReview={role === "owner" ? () => setSection("stores") : undefined} />
      )}
      {section === "stores" && <ReviewQueue userId={userId} canConfigure={role === "owner"} />}
      {section === "products" && <AdminProducts userId={userId} />}
      {section === "team" && <AdminTeam userId={userId} />}
    </>
  );
}

function ReviewQueue({ userId, canConfigure }: { userId: string; canConfigure: boolean }) {
  const [status, setStatus] = useState<AdminStore["status"]>("pending");
  const [page, setPage] = useState(0);
  const [configuredStore, setConfiguredStore] = useState<string | null>(null);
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
      void cache.invalidateQueries({ queryKey: ["storepromo", "admin-metrics"] });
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
                  {canConfigure && (
                    <>
                      <button
                        className="sp-outline"
                        type="button"
                        aria-expanded={configuredStore === store.id}
                        onClick={() =>
                          setConfiguredStore(configuredStore === store.id ? null : store.id)
                        }
                      >
                        {configuredStore === store.id ? "Fechar configuração" : "Configurar loja"}
                      </button>
                      {configuredStore === store.id && (
                        <div className="w-full">
                          <AdminStoreSettingsForm key={store.id} storeId={store.id} />
                          <AdminLoyalty storeId={store.id} approved={store.status === "approved"} />
                        </div>
                      )}
                    </>
                  )}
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
