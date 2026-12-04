import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminStoreSettings, PlatformSettings } from "@/lib/storepromo-admin";
import { storepromoClient } from "@/lib/storepromo";

const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });

function commissionInput(bps: number) {
  return String(bps / 100).replace(".", ",");
}

function parseCommission(text: string) {
  const clean = text.trim().replace(",", ".");
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(clean)) return null;
  const bps = Math.round(Number(clean) * 100);
  return bps <= 10000 ? bps : null;
}

export function AdminPlatformSettings() {
  const cache = useQueryClient();
  const [saved, setSaved] = useState(false);
  const key = ["storepromo", "admin-platform"];
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .rpc("storepromo_admin_platform_settings")
        .single();
      if (error) throw error;
      return data;
    },
  });
  return (
    <section aria-label="Configurações da plataforma">
      <h2>Configurações da plataforma</h2>
      {saved && <p role="status">Comissão salva.</p>}
      {query.isPending ? (
        <p role="status">Carregando configurações…</p>
      ) : query.isError ? (
        <p role="alert">
          Não foi possível carregar as configurações.{" "}
          <button type="button" onClick={() => void query.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <CommissionForm
          key={query.data.revision}
          current={query.data}
          save={async (bps, revision) => {
            setSaved(false);
            const { error } = await storepromoClient().rpc("storepromo_admin_update_platform", {
              p_commission_bps: bps,
              p_revision: revision,
            });
            if (error) throw error;
            setSaved(true);
            await Promise.all([
              cache.invalidateQueries({ queryKey: key }),
              cache.invalidateQueries({ queryKey: ["storepromo", "admin-store-settings"] }),
            ]);
          }}
        />
      )}
    </section>
  );
}

function CommissionForm({
  current,
  save,
}: {
  current: PlatformSettings;
  save: (bps: number, revision: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const bps = parseCommission(String(new FormData(event.currentTarget).get("commission") ?? ""));
    setError("");
    if (bps === null) {
      setError("Informe um percentual de 0 a 100 com até duas casas decimais.");
      return;
    }
    setBusy(true);
    try {
      await save(bps, current.revision);
    } catch {
      setError(
        "Não foi possível salvar. Se outra pessoa alterou a regra, reabra a aba para atualizar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="mt-2">
        A comissão padrão se aplica às lojas sem regra própria. A cobrança começa quando o checkout
        estiver integrado.
      </p>
      <p className="mt-2">
        Comissão atual de <strong>{percent.format(current.default_commission_bps / 10000)}</strong>.
      </p>
      <form className="sp-form" onSubmit={submit}>
        <label>
          Comissão padrão (%)
          <input
            name="commission"
            inputMode="decimal"
            defaultValue={commissionInput(current.default_commission_bps)}
            required
          />
        </label>
        <button className="sp-button" disabled={busy}>
          Salvar comissão padrão
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </>
  );
}

export function AdminStoreSettingsForm({ storeId }: { storeId: string }) {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const key = ["storepromo", "admin-store-settings", storeId];
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .rpc("storepromo_admin_store_settings", { p_store_id: storeId })
        .single();
      if (error) throw error;
      return data;
    },
  });

  if (query.isPending) return <p role="status">Carregando configuração da loja…</p>;
  if (query.isError) {
    return (
      <p role="alert">
        Não foi possível carregar a configuração.{" "}
        <button type="button" onClick={() => void query.refetch()}>
          Tentar novamente
        </button>
      </p>
    );
  }
  return (
    <div className="rounded-2xl border border-border bg-card/50 p-3">
      {message && <p role="status">{message}</p>}
      <StoreRuleForm
        key={query.data.revision}
        current={query.data}
        onEdit={() => setMessage("")}
        save={async (commission, note, revision) => {
          const { error } = await storepromoClient().rpc("storepromo_admin_update_store", {
            p_store_id: storeId,
            p_commission_bps: commission,
            p_internal_note: note,
            p_revision: revision,
          });
          if (error) throw error;
          setMessage("Configuração da loja salva.");
          await cache.invalidateQueries({ queryKey: key });
        }}
      />
    </div>
  );
}

export function StoreRuleForm({
  current,
  save,
  onEdit,
}: {
  current: AdminStoreSettings;
  save: (commission: number | null, note: string, revision: number) => Promise<void>;
  onEdit: () => void;
}) {
  const [custom, setCustom] = useState(current.commission_bps !== null);
  const [commission, setCommission] = useState(
    commissionInput(current.commission_bps ?? current.default_commission_bps),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bps = parseCommission(commission);
  const effective = custom ? bps : current.default_commission_bps;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    onEdit();
    if (custom && bps === null) {
      setError("Informe um percentual de 0 a 100 com até duas casas decimais.");
      return;
    }
    const note = String(new FormData(event.currentTarget).get("note") ?? "");
    setBusy(true);
    try {
      await save(custom ? bps : null, note, current.revision);
    } catch {
      setError("Não foi possível salvar. Reabra a configuração para verificar a regra atual.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sp-form" onSubmit={submit}>
      <label className="!flex items-center gap-2">
        <input
          type="checkbox"
          checked={custom}
          onChange={(event) => {
            setCustom(event.target.checked);
            onEdit();
          }}
        />
        Usar comissão própria para esta loja
      </label>
      {custom && (
        <label>
          Comissão da loja (%)
          <input
            inputMode="decimal"
            value={commission}
            onChange={(event) => {
              setCommission(event.target.value);
              onEdit();
            }}
            required
          />
        </label>
      )}
      {effective !== null && (
        <p>
          Comissão aplicada na regra de <strong>{percent.format(effective / 10000)}</strong>.
        </p>
      )}
      <label>
        Nota interna
        <textarea
          name="note"
          defaultValue={current.internal_note}
          onChange={onEdit}
          maxLength={500}
          rows={3}
        />
      </label>
      <button className="sp-button" disabled={busy}>
        Salvar configuração da loja
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
