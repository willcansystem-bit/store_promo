import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { brl } from "@/lib/storepromo";
import { roleLabels } from "@/lib/storepromo-admin";
import type { AdminRole } from "@/lib/storepromo-admin";
import {
  getDemoMetrics,
  resetDemoStores,
  saveDemoLoyaltyRate,
  saveDemoStoreRule,
  toggleDemoStoreStatus,
  useDemoStores,
} from "@/lib/storepromo-demo";
import { AdminIndicators } from "./AdminOverview";
import { StoreRuleForm } from "./AdminSettings";
import { LoyaltyRuleForm } from "./AdminLoyalty";

const statusLabels = {
  approved: "Aprovada",
  pending: "Pendente",
  suspended: "Suspensa",
};

export function DemoAdmin() {
  const [role, setRole] = useState<AdminRole>("owner");
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const stores = useDemoStores();
  const active = stores.find((store) => store.id === selected);
  const showMetrics = role !== "operations";
  const showStores = role !== "analyst";

  return (
    <div className="grid gap-4">
      <p>
        <strong>Ambiente de demonstração.</strong> As mudanças valem nesta sessão da aba. Recarregar
        a página restaura os exemplos.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex flex-wrap items-center gap-2">
          Perfil administrativo
          <select
            value={role}
            onChange={(event) => {
              setRole(event.target.value as AdminRole);
              setSelected(null);
              setMessage("");
            }}
            className="rounded-xl border border-border bg-background p-2"
          >
            {Object.entries(roleLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="sp-outline"
          type="button"
          onClick={() => {
            resetDemoStores();
            setSelected(null);
            setMessage("");
          }}
        >
          Restaurar exemplos
        </button>
      </div>
      {showMetrics && <AdminIndicators metrics={getDemoMetrics(stores)} />}
      {showStores && (
        <section aria-label="Lojas fictícias">
          <h2>Lojas fictícias</h2>
          <ul className="sp-product-list">
            {stores.map((store) => (
              <li key={store.id}>
                <div>
                  <strong>{store.name}</strong>
                  <br />
                  <span>
                    {statusLabels[store.status]} · {store.neighborhood}
                  </span>
                </div>
                <div className="sp-form-actions">
                  {role === "owner" && (
                    <button
                      className="sp-outline"
                      type="button"
                      aria-label={"Configurar " + store.name}
                      aria-expanded={selected === store.id}
                      onClick={() => {
                        setSelected(selected === store.id ? null : store.id);
                        setMessage("");
                      }}
                    >
                      Configurar
                    </button>
                  )}
                  <button
                    className="sp-outline"
                    type="button"
                    aria-label={
                      (store.status === "approved"
                        ? "Suspender "
                        : store.status === "suspended"
                          ? "Reativar "
                          : "Aprovar ") + store.name
                    }
                    onClick={() => toggleDemoStoreStatus(store.id)}
                  >
                    {store.status === "approved"
                      ? "Suspender"
                      : store.status === "suspended"
                        ? "Reativar"
                        : "Aprovar"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {role === "owner" && active && (
            <div className="mt-4 rounded-2xl border border-border bg-card/60 p-3">
              <h3 className="font-semibold">{active.name}</h3>
              {message && <p role="status">{message}</p>}
              <StoreRuleForm
                key={active.id + ":" + active.settings.revision}
                current={active.settings}
                onEdit={() => setMessage("")}
                save={async (commission, note, revision) => {
                  saveDemoStoreRule(active.id, commission, note, revision);
                  setMessage("Configuração salva nesta demonstração.");
                }}
              />
              <section aria-label="Clube de Fidelidade" className="mt-3 border-t pt-3">
                <h4 className="font-semibold">Clube de Fidelidade</h4>
                <LoyaltyRuleForm
                  key={active.id + ":" + active.loyalty_earn_bps}
                  current={{ earn_bps: active.loyalty_earn_bps ?? 0, revision: 0 }}
                  onEdit={() => setMessage("")}
                  save={async (bps) => {
                    saveDemoLoyaltyRate(active.id, bps);
                    setMessage("Regra de fidelidade salva nesta demonstração.");
                  }}
                />
              </section>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function DemoSeller() {
  const stores = useDemoStores();
  const [selected, setSelected] = useState(stores[0]?.id);
  const store = stores.find((entry) => entry.id === selected);
  if (!store) return null;
  const fulfillment = [store.pickup ? "Retirada" : null, store.delivery ? "Entrega" : null]
    .filter(Boolean)
    .join(" e ");

  return (
    <div className="grid gap-3">
      <p>Ambiente de demonstração. Escolha uma loja para conferir o perfil do lojista.</p>
      <label className="grid gap-1">
        Loja fictícia
        <select
          value={store.id}
          onChange={(event) => setSelected(event.target.value)}
          className="rounded-xl border border-border bg-background p-2"
        >
          {stores.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>
      <section className="grid gap-2">
        <h2>{store.name}</h2>
        <p>
          {statusLabels[store.status]} · {store.neighborhood} · {fulfillment}
        </p>
        <p>{store.description}</p>
        {store.status === "approved" && (
          <Link to="/lojas/$slug" params={{ slug: store.slug }} className="sp-shop-link">
            Ver perfil na vitrine
          </Link>
        )}
      </section>
      <section>
        <h3 className="font-semibold">Produtos cadastrados</h3>
        <ul className="sp-product-list">
          {store.catalog.map((product) => (
            <li key={product.id}>
              <strong>{product.name}</strong>
              <span>
                {brl.format(product.price_cents / 100)} ·{" "}
                {product.stock > 0 ? "Estoque " + product.stock : "Sem estoque"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
