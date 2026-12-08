import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminStoreSettings } from "@/lib/storepromo-admin";
import { storepromoClient } from "@/lib/storepromo";

const percentInput = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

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
  save: (commission: number, note: string, revision: number) => Promise<void>;
  onEdit: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    onEdit();
    const fields = new FormData(event.currentTarget);
    const raw = String(fields.get("commission") ?? "").trim().replace(",", ".");
    const commissionBps = Math.round(Number(raw) * 100);
    if (!/^[0-9]{1,3}(?:\.[0-9]{1,2})?$/.test(raw) || commissionBps > 10000) {
      setError("Informe uma comissão entre 0% e 100%, com até duas casas decimais.");
      return;
    }
    const note = String(fields.get("note") ?? "");
    setBusy(true);
    try {
      await save(commissionBps, note, current.revision);
    } catch {
      setError("Não foi possível salvar. Reabra a configuração para verificar a regra atual.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sp-form" onSubmit={submit}>
      <label>
        Comissão da plataforma (%)
        <input
          name="commission"
          inputMode="decimal"
          defaultValue={percentInput.format(
            (current.commission_bps ?? current.default_commission_bps) / 100,
          )}
          disabled={busy}
          required
          onChange={() => {
            setError("");
            onEdit();
          }}
        />
      </label>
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
