import { useState } from "react";
import type { FormEvent } from "react";
import type { ProductVariant } from "@/lib/storepromo";

const maxStock = 1_000_000;
const maxVariants = 20;

export type Inventory = { stock: number; variants: ProductVariant[]; made_to_order?: boolean };

export function ProductInventory({
  stock,
  variants,
  made_to_order,
  madeToOrderAvailable,
  busy,
  onSave,
}: Inventory & {
  madeToOrderAvailable?: boolean;
  busy: boolean;
  onSave: (inventory: Inventory) => void;
}) {
  const [madeToOrder, setMadeToOrder] = useState(made_to_order === true);
  const [ids, setIds] = useState(() => variants.map((variant) => variant.id));
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const options = ids.map((id) => ({
      id,
      name: String(fields.get(`name-${id}`)).trim(),
      stock: madeToOrder ? 0 : Number(fields.get(`stock-${id}`)),
    }));
    const names = new Set(options.map((option) => option.name.toLocaleLowerCase("pt-BR")));
    if (names.has("") || names.size !== options.length) {
      setError("Informe um nome diferente para cada variante.");
      return;
    }

    const total = options.length
      ? options.reduce((sum, option) => sum + option.stock, 0)
      : madeToOrder ? 0 : Number(fields.get("stock"));
    if (!Number.isInteger(total) || total < 0 || total > maxStock) {
      setError("Informe um estoque total de até 1 milhão de unidades.");
      return;
    }

    setError("");
    onSave({
      stock: total,
      variants: options,
      ...(madeToOrderAvailable ? { made_to_order: madeToOrder } : {}),
    });
  }

  return (
    <form className="sp-form" onSubmit={submit}>
      {madeToOrderAvailable && (
        <label className="!flex items-center gap-2">
          <input
            type="checkbox"
            checked={madeToOrder}
            onChange={(event) => setMadeToOrder(event.target.checked)}
          />
          Feito sob pedido
        </label>
      )}
      {madeToOrder && !made_to_order && (
        <p>Ao salvar, as quantidades serão zeradas e os nomes das variantes serão mantidos.</p>
      )}
      {ids.length === 0 && (
        <label hidden={madeToOrder} className={madeToOrder ? "!hidden" : undefined}>
          Quantidade em estoque
          <input
            name="stock"
            type="number"
            min={0}
            max={maxStock}
            defaultValue={variants.length ? 0 : stock}
            disabled={madeToOrder}
            required={!madeToOrder}
          />
        </label>
      )}
      {ids.map((id, index) => {
        const option = variants.find((variant) => variant.id === id);
        return (
          <fieldset key={id} className="grid gap-2">
            <legend className="font-semibold">Variante {index + 1}</legend>
            <label>
              Nome da variante
              <input name={`name-${id}`} defaultValue={option?.name} required maxLength={60} />
            </label>
            <label hidden={madeToOrder}>
              Quantidade da variante
              <input
                name={`stock-${id}`}
                type="number"
                min={0}
                max={maxStock}
                defaultValue={option?.stock ?? 0}
                disabled={madeToOrder}
                required={!madeToOrder}
              />
            </label>
            <button
              type="button"
              className="sp-outline"
              disabled={busy}
              onClick={() => setIds((current) => current.filter((value) => value !== id))}
            >
              Remover variante {index + 1}
            </button>
          </fieldset>
        );
      })}
      <button
        type="button"
        className="sp-outline"
        disabled={busy || ids.length >= maxVariants}
        onClick={() => setIds((current) => [...current, crypto.randomUUID()])}
      >
        Adicionar variante
      </button>
      <button className="sp-button" disabled={busy}>
        Salvar estoque
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
