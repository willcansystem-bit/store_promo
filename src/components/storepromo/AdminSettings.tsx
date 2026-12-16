import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminStoreSettings } from "@/lib/storepromo-admin";
import { parsePrice } from "@/lib/storepromo-offers";
import { brl, storepromoClient } from "@/lib/storepromo";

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
  const [rate, setRate] = useState(() =>
    percentInput.format((current.commission_bps ?? current.default_commission_bps) / 100),
  );
  const raw = rate.trim().replace(",", ".");
  const bps = Math.round(Number(raw) * 100);
  const commissionBps = /^[0-9]{1,3}(?:\.[0-9]{1,2})?$/.test(raw) && bps <= 10000 ? bps : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    onEdit();
    const fields = new FormData(event.currentTarget);
    if (commissionBps === null) {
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
    <div className="sp-form">
      <form className="sp-form" onSubmit={submit}>
        <label>
          Comissão da plataforma (%)
          <input
            name="commission"
            inputMode="decimal"
            value={rate}
            disabled={busy}
            required
            onChange={(event) => {
              setRate(event.target.value);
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
      <CommissionPreview bps={commissionBps} />
    </div>
  );
}

function CommissionPreview({ bps }: { bps: number | null }) {
  const [subtotal, setSubtotal] = useState("100,00");
  const [coupon, setCoupon] = useState("");
  const products = parsePrice(subtotal);
  const discount = /^(?:0{1,7}(?:[.,]0{1,2})?)?$/.test(coupon.trim()) ? 0 : parsePrice(coupon);
  const base =
    products !== null && discount !== null && discount <= products ? products - discount : null;
  const fee = base !== null && bps !== null ? Math.round((base * bps) / 10000) : null;

  return (
    <details className="rounded-xl border border-border p-3">
      <summary className="cursor-pointer font-semibold">Simular comissão</summary>
      <div className="sp-form mt-3">
        <p>
          Usa o percentual acima, mesmo antes de salvar. Frete e taxas de pagamento ficam fora da
          simulação.
        </p>
        <label>
          Subtotal dos produtos (R$)
          <input
            inputMode="decimal"
            value={subtotal}
            onChange={(event) => setSubtotal(event.target.value)}
          />
        </label>
        <label>
          Cupom da loja (R$)
          <input
            inputMode="decimal"
            value={coupon}
            placeholder="0,00"
            onChange={(event) => setCoupon(event.target.value)}
          />
        </label>
        <div aria-live="polite">
          {bps === null ? (
            <p>Confira o percentual de comissão acima.</p>
          ) : products === null ? (
            <p>Informe um subtotal positivo, por exemplo 100,00.</p>
          ) : base === null || fee === null ? (
            <p>Informe um desconto entre zero e o subtotal dos produtos.</p>
          ) : (
            <>
              <p>Base de cálculo {brl.format(base / 100)}</p>
              <p>Comissão da plataforma {brl.format(fee / 100)}</p>
              <p className="font-semibold">Parcela da loja {brl.format((base - fee) / 100)}</p>
            </>
          )}
        </div>
      </div>
    </details>
  );
}
