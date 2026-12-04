import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { brl, storepromoClient } from "@/lib/storepromo";

const bucket = "storepromo-product-photos";
const maxBytes = 5 * 1024 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function ProductManager({ storeId }: { storeId: string }) {
  const cache = useQueryClient();
  const queryKey = ["storepromo", "merchant-products", storeId];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const products = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .from("storepromo_products")
        .select("id,name,price_cents,stock,active")
        .eq("store_id", storeId)
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const price = String(fields.get("price")).trim().replace(",", ".");
    const photo = fields.get("photo");
    const stock = Number(fields.get("stock"));
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(price) || Number(price) <= 0) {
      setMessage("Informe um preço maior que zero com até duas casas decimais.");
      return;
    }
    if (
      !(photo instanceof File) ||
      !photo.size ||
      !extensions[photo.type] ||
      photo.size > maxBytes
    ) {
      setMessage("Selecione uma foto JPG, PNG ou WebP de até 5 MB.");
      return;
    }
    setMessage("");
    setBusy(true);
    const db = storepromoClient();
    const imagePath = storeId + "/" + crypto.randomUUID() + "." + extensions[photo.type];
    try {
      const upload = await db.storage
        .from(bucket)
        .upload(imagePath, photo, { contentType: photo.type });
      if (upload.error) throw upload.error;
      const { error } = await db.from("storepromo_products").insert({
        store_id: storeId,
        name: String(fields.get("name")).trim(),
        description: String(fields.get("description")).trim(),
        price_cents: Math.round(Number(price) * 100),
        stock,
        image_path: imagePath,
      });
      if (error) {
        // A rejected write with a PostgreSQL error code confirms that no row uses the upload.
        if (/^[0-9A-Z]{5}$/.test(error.code ?? ""))
          await db.storage.from(bucket).remove([imagePath]);
        throw error;
      }
      form.reset();
      setMessage("Produto salvo como rascunho.");
      void cache.invalidateQueries({ queryKey });
    } catch {
      setMessage(
        "Não foi possível confirmar o cadastro. Confira a lista antes de tentar novamente.",
      );
      void cache.invalidateQueries({ queryKey });
    } finally {
      setBusy(false);
    }
  }

  async function toggle(id: string, active: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await storepromoClient()
        .from("storepromo_products")
        .update({ active })
        .eq("id", id)
        .eq("store_id", storeId)
        .select("id")
        .single();
      if (error) throw error;
      await Promise.all([
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] }),
      ]);
    } catch {
      setMessage("Não foi possível alterar a publicação. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass-post sp-form-panel rounded-3xl border">
      <h2>Produtos</h2>
      <form className="sp-form" onSubmit={save}>
        <label>
          Nome do produto
          <input name="name" required minLength={2} maxLength={140} />
        </label>
        <label>
          Descrição
          <textarea name="description" required maxLength={1000} rows={3} />
        </label>
        <label>
          Preço em reais
          <input name="price" inputMode="decimal" placeholder="29,90" required />
        </label>
        <label>
          Quantidade em estoque
          <input
            name="stock"
            type="number"
            min={0}
            max={1000000}
            step={1}
            defaultValue={1}
            required
          />
        </label>
        <label>
          Foto do produto
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
        </label>
        <button className="sp-button" disabled={busy}>
          Adicionar produto
        </button>
      </form>
      {message && (
        <p role="status" className="sp-message">
          {message}
        </p>
      )}
      {products.isPending ? (
        <p role="status">Carregando produtos…</p>
      ) : products.isError ? (
        <p role="alert">
          Não foi possível carregar os produtos.{" "}
          <button type="button" onClick={() => void products.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : products.data.length === 0 ? (
        <p>Nenhum produto cadastrado.</p>
      ) : (
        <ul className="sp-product-list">
          {products.data.map((product) => (
            <li key={product.id}>
              <div>
                <strong>{product.name}</strong>
                <br />
                <span>
                  {brl.format(product.price_cents / 100)} · {product.stock} em estoque ·{" "}
                  {product.active ? "Publicado" : "Rascunho"}
                </span>
              </div>
              <button
                type="button"
                className="sp-outline"
                disabled={busy}
                onClick={() => void toggle(product.id, !product.active)}
              >
                {product.active ? "Despublicar" : "Publicar"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
