import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { brl, readMerchantProducts, storepromoClient } from "@/lib/storepromo";
import type { ProductOfferFields } from "@/lib/storepromo";
import { parsePrice, productCategories } from "@/lib/storepromo-offers";
import type { ProductCategory } from "@/lib/storepromo-offers";
import { ProductInventory } from "./ProductInventory";
import type { Inventory } from "./ProductInventory";

const bucket = "storepromo-product-photos";
const maxBytes = 5 * 1024 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function readOfferFields(form: FormData, price: number): ProductOfferFields | null {
  const category = String(form.get("category") ?? "");
  const value = String(form.get("sale_price") ?? "").trim();
  const salePrice = value ? parsePrice(value) : null;
  if (value && (salePrice === null || salePrice >= price)) return null;

  return {
    category: Object.hasOwn(productCategories, category) ? (category as ProductCategory) : null,
    sale_price_cents: salePrice,
  };
}

function OfferFields({ product }: { product?: ProductOfferFields }) {
  return (
    <>
      <label>
        Categoria
        <select name="category" defaultValue={product?.category ?? ""}>
          <option value="">Sem categoria</option>
          {Object.entries(productCategories).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Preço promocional em reais (opcional)
        <input
          name="sale_price"
          inputMode="decimal"
          placeholder="19,90"
          defaultValue={
            product?.sale_price_cents == null
              ? ""
              : (product.sale_price_cents / 100).toFixed(2).replace(".", ",")
          }
        />
      </label>
    </>
  );
}

const invalidOffer = "Informe um preço promocional maior que zero e menor que o preço normal.";

export function ProductManager({ storeId }: { storeId: string }) {
  const cache = useQueryClient();
  const queryKey = ["storepromo", "merchant-products", storeId];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const products = useQuery({
    queryKey,
    queryFn: () => readMerchantProducts(storeId),
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const price = parsePrice(String(fields.get("price")));
    const photo = fields.get("photo");
    const stock = Number(fields.get("stock"));
    if (price === null) {
      setMessage("Informe um preço maior que zero com até duas casas decimais.");
      return;
    }
    const offer = products.data?.offersAvailable ? readOfferFields(fields, price) : {};
    if (!offer) {
      setMessage(invalidOffer);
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
        price_cents: price,
        ...offer,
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

  async function saveOffer(event: FormEvent<HTMLFormElement>, id: string, price: number) {
    event.preventDefault();
    if (busy) return;
    const offer = readOfferFields(new FormData(event.currentTarget), price);
    if (!offer) {
      setMessage(invalidOffer);
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const { error } = await storepromoClient()
        .from("storepromo_products")
        .update(offer)
        .eq("id", id)
        .eq("store_id", storeId)
        .select("id")
        .single();
      if (error) throw error;
      await Promise.all([
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] }),
      ]);
      setMessage("Categoria e oferta atualizadas.");
    } catch {
      setMessage("Não foi possível salvar a oferta. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function saveInventory(id: string, revision: number, inventory: Inventory) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await storepromoClient()
        .from("storepromo_products")
        .update(inventory)
        .eq("id", id)
        .eq("store_id", storeId)
        .eq("inventory_revision", revision)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      await Promise.all([
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] }),
      ]);
      setMessage(
        data
          ? "Estoque atualizado."
          : "O estoque mudou desde a abertura da edição. Confira os valores e tente novamente.",
      );
    } catch {
      setMessage("Não foi possível confirmar a atualização do estoque.");
      void cache.invalidateQueries({ queryKey });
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
          Preço normal em reais
          <input name="price" inputMode="decimal" placeholder="29,90" required />
        </label>
        {products.data?.offersAvailable && <OfferFields />}
        {products.data && !products.data.offersAvailable && (
          <p className="sp-demo">Categorias e ofertas serão liberadas após atualizar o Supabase.</p>
        )}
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
      ) : products.data.items.length === 0 ? (
        <p>Nenhum produto cadastrado.</p>
      ) : (
        <ul className="sp-product-list">
          {products.data.items.map(({ inventory_revision: revision, ...product }) => (
            <li key={product.id}>
              <div>
                <strong>{product.name}</strong>
                <br />
                <span>
                  {brl.format(product.price_cents / 100)} · {product.stock} em estoque ·{" "}
                  {product.active ? "Publicado" : "Rascunho"}
                </span>
                {product.sale_price_cents != null && (
                  <p>Preço promocional {brl.format(product.sale_price_cents / 100)}</p>
                )}
                {revision !== undefined && (
                  <details className="mt-2">
                    <summary className="sp-shop-link cursor-pointer">
                      Editar estoque e variantes
                    </summary>
                    <ProductInventory
                      key={revision}
                      stock={product.stock}
                      variants={product.variants ?? []}
                      busy={busy}
                      onSave={(inventory) => void saveInventory(product.id, revision, inventory)}
                    />
                  </details>
                )}
                {products.data?.offersAvailable && (
                  <details className="mt-2">
                    <summary className="sp-shop-link cursor-pointer">
                      Editar categoria e oferta
                    </summary>
                    <form
                      className="sp-form"
                      onSubmit={(event) => void saveOffer(event, product.id, product.price_cents)}
                    >
                      <OfferFields product={product} />
                      <button className="sp-outline" disabled={busy}>
                        Salvar oferta
                      </button>
                    </form>
                  </details>
                )}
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
