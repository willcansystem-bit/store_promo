import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { brl, storepromoClient } from "@/lib/storepromo";
import { isMissingAdminSchema } from "@/lib/storepromo-admin";
import { formatLoyaltyRate, loyaltyPoints } from "@/lib/storepromo-loyalty";
import type { LoyaltyPurchase, LoyaltyRule } from "@/lib/storepromo-loyalty";
import { parsePrice } from "@/lib/storepromo-offers";

export function AdminLoyalty({ storeId, approved }: { storeId: string; approved: boolean }) {
  const cache = useQueryClient();
  const [saved, setSaved] = useState(false);
  const key = ["storepromo", "loyalty-rule", storeId];
  const rule = useQuery({
    queryKey: key,
    retry: false,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .rpc("storepromo_admin_loyalty_rule", { p_store_id: storeId })
        .single();
      if (error) throw error;
      return data;
    },
  });

  return (
    <section aria-label="Clube de Fidelidade" className="mt-3 grid gap-3 rounded-2xl border p-3">
      <h3 className="font-semibold">Clube de Fidelidade</h3>
      {rule.isPending ? (
        <p role="status">Carregando regra da loja…</p>
      ) : rule.isError ? (
        <p role="status">
          {isMissingAdminSchema(rule.error)
            ? "A fidelidade será liberada após a atualização do Supabase."
            : "Não foi possível carregar a fidelidade desta loja."}{" "}
          <button type="button" onClick={() => void rule.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <>
          {saved && <p role="status">Regra de fidelidade salva.</p>}
          <LoyaltyRuleForm
            key={rule.data.revision}
            current={rule.data}
            onEdit={() => setSaved(false)}
            save={async (bps, revision) => {
              const { error } = await storepromoClient().rpc("storepromo_admin_save_loyalty_rule", {
                p_store_id: storeId,
                p_earn_bps: bps,
                p_revision: revision,
              });
              if (error) throw error;
              setSaved(true);
              await Promise.all([
                cache.invalidateQueries({ queryKey: key }),
                cache.invalidateQueries({ queryKey: ["storepromo", "loyalty-rate", storeId] }),
              ]);
            }}
          />
          {approved && <ConfirmedPurchaseForm storeId={storeId} />}
        </>
      )}
    </section>
  );
}

export function LoyaltyRuleForm({
  current,
  onEdit,
  save,
}: {
  current: LoyaltyRule;
  onEdit: () => void;
  save: (bps: number, revision: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    onEdit();
    setError("");
    const raw = String(new FormData(event.currentTarget).get("rate")).trim().replace(",", ".");
    const bps = Math.round(Number(raw) * 100);
    if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(raw) || bps > 1000) {
      setError("Informe um percentual entre 0% e 10%, com até duas casas decimais.");
      return;
    }
    setBusy(true);
    try {
      await save(bps, current.revision);
    } catch {
      setError(
        "Não foi possível salvar a regra. Reabra a configuração para consultar o valor atual.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sp-form" onSubmit={submit}>
      <p>
        {current.earn_bps ? (
          <>
            Percentual atual de <strong>{formatLoyaltyRate(current.earn_bps)}</strong> sobre o valor
            pago dos produtos.
          </>
        ) : (
          "O acúmulo está desativado nesta loja."
        )}
      </p>
      <label>
        Percentual de pontos por compra (%)
        <input
          name="rate"
          inputMode="decimal"
          defaultValue={String(current.earn_bps / 100).replace(".", ",")}
          onChange={onEdit}
          required
        />
      </label>
      <p>Use 0% para pausar novos pontos. O saldo existente continua disponível para resgate.</p>
      <button className="sp-button" disabled={busy}>
        Salvar regra de fidelidade
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function ConfirmedPurchaseForm({ storeId }: { storeId: string }) {
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [purchase, setPurchase] = useState<LoyaltyPurchase | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setPurchase(null);
    const form = event.currentTarget;
    const fields = new FormData(form);
    const receipt = String(fields.get("receipt")).trim();
    const buyer = String(fields.get("buyer")).trim();
    const subtotal = parsePrice(String(fields.get("subtotal")));
    const discount = String(fields.get("discount")).trim();
    const points = !discount || /^0+(?:[,.]0{1,2})?$/.test(discount) ? 0 : parsePrice(discount);
    if (!receipt || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(buyer)) {
      setError("Informe a referência da compra e o código de fidelidade do cliente.");
      return;
    }
    if (subtotal === null || subtotal > 100_000_000 || points === null || points > subtotal) {
      setError("Confira o subtotal dos produtos e o valor do desconto aplicado.");
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await storepromoClient()
        .rpc("storepromo_admin_record_loyalty_purchase", {
          p_store_id: storeId,
          p_receipt: receipt,
          p_buyer_id: buyer,
          p_subtotal_cents: subtotal,
          p_points_used: points,
        })
        .single();
      if (error) {
        if (["22023", "23505", "23514"].includes(error.code)) {
          setError(error.message);
          return;
        }
        throw error;
      }
      setPurchase(data);
      form.reset();
      void cache.invalidateQueries({
        queryKey: ["storepromo", "loyalty-balances", buyer.toLowerCase()],
      });
    } catch {
      setError("Não foi possível confirmar o registro. Tente novamente com a mesma referência.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="border-t pt-3">
      <summary className="sp-shop-link cursor-pointer">Registrar compra confirmada</summary>
      <form className="sp-form" onSubmit={submit}>
        <p>
          Use a referência do comprovante. Preencha o desconto somente quando o cliente autorizar o
          uso dos pontos.
        </p>
        <label>
          Referência da compra
          <input name="receipt" maxLength={80} required />
        </label>
        <label>
          Código de fidelidade do cliente
          <input name="buyer" maxLength={36} required />
        </label>
        <label>
          Subtotal dos produtos antes do resgate (R$)
          <input name="subtotal" inputMode="decimal" required />
        </label>
        <label>
          Desconto com pontos aplicado (R$)
          <input name="discount" inputMode="decimal" placeholder="Opcional" />
        </label>
        <button className="sp-outline" disabled={busy}>
          Registrar compra
        </button>
        {error && <p role="alert">{error}</p>}
        {purchase && (
          <p role="status">
            Compra registrada. Pontos gerados {loyaltyPoints.format(purchase.points_credited)}.
            Desconto {brl.format(purchase.discount_cents / 100)}. Valor pago em produtos{" "}
            {brl.format(purchase.paid_cents / 100)}.
          </p>
        )}
      </form>
    </details>
  );
}
