import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  prepareProductMedia, productMediaTypes, productPhotoTypes, ProductMediaError,
  removeUnusedProductMedia, uploadProductMedia,
} from "@/lib/storepromo-product-media";
import { brl, readMerchantProducts, storepromoClient } from "@/lib/storepromo";
import type { FulfillmentAvailability, ProductFulfillment, ProductOfferFields, Registration } from "@/lib/storepromo";
import {
  defaultPromotionLabel,
  hasPromotionExpired,
  parsePrice,
  parsePromotionDeadline,
  productCategories,
  promotionDay,
  promotionDeadlineInput,
  promotionLabelLimit,
} from "@/lib/storepromo-offers";
import type { DailyPromotionFields, ProductCategory } from "@/lib/storepromo-offers";
import { ProductInventory } from "./ProductInventory";
import type { Inventory } from "./ProductInventory";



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

function readDailyPromotion(fields: FormData): DailyPromotionFields | null {
  if (!fields.has("daily_promotion")) return { promotion_date: null, promotion_label: null };
  const date = String(fields.get("promotion_date") ?? "");
  const label = String(fields.get("promotion_label") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || label.length > promotionLabelLimit) return null;
  return { promotion_date: date, promotion_label: label || null };
}

function readPromotionExpiry(
  fields: FormData, offer: ProductOfferFields, promotion: DailyPromotionFields, current?: string | null,
): Pick<DailyPromotionFields, "promotion_expires_at"> | null {
  const value = String(fields.get("promotion_expires_at") ?? "");
  if (!value) return { promotion_expires_at: null };
  const unchanged = current && promotionDeadlineInput(new Date(current)) === value;
  if (!offer.sale_price_cents && !promotion.promotion_date) {
    return unchanged ? { promotion_expires_at: null } : null;
  }
  const expiry = unchanged ? current : parsePromotionDeadline(value);
  if (!expiry || (!unchanged && Date.parse(expiry) <= Date.now())) return null;

  const date = promotion.promotion_date;
  if (date && value <= date + "T00:00") return null;
  return { promotion_expires_at: expiry };
}

function PromotionExpiryInput({ expiresAt }: { expiresAt?: string | null | undefined }) {
  return (
    <label>
      Fim da promoção (opcional)
      <input
        type="datetime-local"
        name="promotion_expires_at"
        defaultValue={expiresAt ? promotionDeadlineInput(new Date(expiresAt)) : ""}
      />
      <span className="sp-demo">Horário de Brasília. Encerra o preço promocional e o selo.</span>
    </label>
  );
}

function DailyPromotionInputs({ product }: { product?: ProductOfferFields }) {
  return (
    <fieldset>
      <legend>Selo na foto</legend>
      <label className="sp-daily-promotion-toggle flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          name="daily_promotion"
          defaultChecked={Boolean(product?.promotion_date)}
        />
        {defaultPromotionLabel}
      </label>
      <div className="sp-daily-promotion-fields w-full gap-2">
        <label className="grid gap-1">
          Dia da promoção
          <input type="date" name="promotion_date" defaultValue={product?.promotion_date ?? promotionDay()} />
        </label>
        <label className="grid gap-1">
          Texto do selo (opcional)
          <input
            name="promotion_label"
            placeholder={defaultPromotionLabel}
            maxLength={promotionLabelLimit}
            defaultValue={product?.promotion_label ?? ""}
          />
        </label>
      </div>
    </fieldset>
  );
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
const invalidPromotion = "Escolha o dia da promoção e use até 32 caracteres no texto do selo.";
const invalidExpiry = "Escolha um fim no futuro e depois do início da promoção. Defina um preço promocional ou um selo.";

const activeProductStatus: Record<Registration["status"], string> = {
  approved: "Publicado",
  pending: "Ativo · aguardando aprovação da loja",
  suspended: "Ativo · loja suspensa",
};

function FulfillmentField({
  availability,
  mode,
}: {
  availability: FulfillmentAvailability;
  mode?: ProductFulfillment | null | undefined;
}) {
  return (
    <label>
      Entrega e retirada do produto
      <select name="fulfillment_mode" defaultValue={mode ?? ""}>
        <option value="">Conforme a loja</option>
        {availability.pickup && <option value="pickup">Só retirada</option>}
        {availability.delivery && <option value="delivery">Só entrega</option>}
        {availability.pickup && availability.delivery && <option value="both">Retirada e entrega</option>}
        {((mode === "pickup" && !availability.pickup) ||
          (mode === "delivery" && !availability.delivery) ||
          (mode === "both" && (!availability.pickup || !availability.delivery))) && (
          <option value={mode} disabled>Modalidade anterior indisponível</option>
        )}
      </select>
    </label>
  );
}

function readFulfillment(value: FormDataEntryValue | null): ProductFulfillment | null {
  return value === "pickup" || value === "delivery" || value === "both" ? value : null;
}

export function ProductManager({
  storeId,
  storeStatus,
  availability,
}: {
  storeId: string;
  storeStatus: Registration["status"];
  availability?: FulfillmentAvailability;
}) {
  const cache = useQueryClient();
  const queryKey = ["storepromo", "merchant-products", storeId];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [madeToOrder, setMadeToOrder] = useState(false);
  const products = useQuery({
    queryKey,
    queryFn: () => readMerchantProducts(storeId),
  });
  const videoAvailable = products.data?.videoAvailable === true;
  const editFulfillment = products.data?.fulfillmentAvailable ? availability : undefined;

  async function prepareUpload(file: FormDataEntryValue | null) {
    if (!(file instanceof File)) throw new ProductMediaError("Selecione um arquivo.");
    setMessage("Compactando a mídia…");
    const media = await prepareProductMedia(file, videoAvailable);
    setMessage("Enviando a mídia compactada…");
    return uploadProductMedia(storeId, media, videoAvailable);
  }

  async function replaceMedia(
    event: FormEvent<HTMLFormElement>,
    product: { id: string; image_path: string | null; video_path?: string | null },
  ) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    try {
      const next = await prepareUpload(new FormData(form).get("photo"));
      let query = storepromoClient().from("storepromo_products").update(next)
        .eq("id", product.id).eq("store_id", storeId);
      query = product.image_path ? query.eq("image_path", product.image_path) : query.is("image_path", null);
      if (videoAvailable) {
        query = product.video_path ? query.eq("video_path", product.video_path) : query.is("video_path", null);
      }
      const { data, error } = await query.select("id").maybeSingle();
      if (error || !data) {
        if (!error || /^[0-9A-Z]{5}$/.test(error.code ?? "")) await removeUnusedProductMedia(next);
        if (error) throw error;
        setMessage("O anúncio mudou. Confira a mídia atual antes de tentar de novo.");
      } else {
        form.reset();
        await removeUnusedProductMedia(product);
        setMessage("Mídia do anúncio atualizada.");
      }
    } catch (error) {
      setMessage(error instanceof ProductMediaError ? error.message : "Não foi possível confirmar a atualização da mídia.");
    } finally {
      void cache.invalidateQueries({ queryKey });
      void cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] });
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const price = parsePrice(String(fields.get("price")));
    if (busy) return;
    const onDemand = products.data?.madeToOrderAvailable === true && madeToOrder;
    const stock = onDemand ? 0 : Number(fields.get("stock"));
    if (price === null) {
      setMessage("Informe um preço maior que zero com até duas casas decimais.");
      return;
    }
    const offer = products.data?.offersAvailable ? readOfferFields(fields, price) : {};
    if (!offer) {
      setMessage(invalidOffer);
      return;
    }
    const promotion = products.data?.dailyPromotionsAvailable ? readDailyPromotion(fields) : {};
    if (!promotion) {
      setMessage(invalidPromotion);
      return;
    }
    const expiry = products.data?.promotionExpiryAvailable ? readPromotionExpiry(fields, offer, promotion) : {};
    if (!expiry) {
      setMessage(invalidExpiry);
      return;
    }
    setBusy(true);
    try {
      const media = await prepareUpload(fields.get("photo"));
      const { error } = await storepromoClient().from("storepromo_products").insert({
        store_id: storeId,
        name: String(fields.get("name")).trim(),
        description: String(fields.get("description")).trim(),
        price_cents: price,
        ...offer,
        ...promotion,
        ...expiry,
        ...(editFulfillment ? { fulfillment_mode: readFulfillment(fields.get("fulfillment_mode")) } : {}),
        ...(onDemand ? { made_to_order: true } : {}),
        stock,
        ...media,
      });
      if (error) {
        // A rejected write with a PostgreSQL error code confirms that no row uses the upload.
        if (/^[0-9A-Z]{5}$/.test(error.code ?? ""))
          await removeUnusedProductMedia(media);
        throw error;
      }
      form.reset();
      setMadeToOrder(false);
      setMessage("Produto salvo como rascunho.");
      void cache.invalidateQueries({ queryKey });
    } catch (error) {
      setMessage(error instanceof ProductMediaError
        ? error.message
        : "Não foi possível confirmar o cadastro. Confira a lista antes de tentar novamente.");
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

  async function saveOffer(
    event: FormEvent<HTMLFormElement>, id: string, price: number, currentExpiry?: string | null,
  ) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const offer = readOfferFields(fields, price);
    if (!offer) {
      setMessage(invalidOffer);
      return;
    }

    const promotion = products.data?.dailyPromotionsAvailable ? readDailyPromotion(fields) : {};
    if (!promotion) {
      setMessage(invalidPromotion);
      return;
    }

    const expiry = products.data?.promotionExpiryAvailable
      ? readPromotionExpiry(fields, offer, promotion, currentExpiry) : {};
    if (!expiry) {
      setMessage(invalidExpiry);
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const { error } = await storepromoClient()
        .from("storepromo_products")
        .update({ ...offer, ...promotion, ...expiry })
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

  async function saveFulfillment(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (busy) return;
    const value = new FormData(event.currentTarget).get("fulfillment_mode");
    if (value === null) {
      setMessage("Escolha uma modalidade disponível para o produto.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await storepromoClient().from("storepromo_products")
        .update({ fulfillment_mode: readFulfillment(value) })
        .eq("id", id).eq("store_id", storeId).select("id").single();
      if (error) throw error;
      await Promise.all([
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] }),
      ]);
      setMessage("Modalidade do produto atualizada.");
    } catch {
      setMessage("Não foi possível salvar a modalidade do produto.");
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
    } catch (error) {
      setMessage(
        error && typeof error === "object" && "code" in error && error.code === "55000"
          ? "Este produto tem um pagamento pendente. Aguarde a confirmação ou expiração antes de mudar a disponibilidade."
          : "Não foi possível confirmar a atualização do estoque.",
      );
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
        {editFulfillment && <FulfillmentField availability={editFulfillment} />}
        {availability && products.data?.fulfillmentAvailable === false && (
          <p className="sp-demo">Entrega e retirada seguem as opções da loja até a atualização do Supabase.</p>
        )}
        {products.data?.offersAvailable && <OfferFields />}
        {products.data?.dailyPromotionsAvailable && <DailyPromotionInputs />}
        {products.data?.promotionExpiryAvailable && <PromotionExpiryInput />}
        {products.data?.promotionExpiryAvailable === false && (
          <p className="sp-demo">O prazo de promoção depende da atualização do Supabase.</p>
        )}
        {products.data && products.data.dailyPromotionsAvailable === false && (
          <p className="sp-demo">O selo Promoção do dia depende da atualização do Supabase.</p>
        )}
        {products.data && !products.data.offersAvailable && (
          <p className="sp-demo">Categorias e ofertas serão liberadas após atualizar o Supabase.</p>
        )}
        {products.data?.madeToOrderAvailable ? (
          <label className="!flex items-center gap-2">
            <input
              type="checkbox"
              checked={madeToOrder}
              onChange={(event) => setMadeToOrder(event.target.checked)}
            />
            Feito sob pedido
          </label>
        ) : products.data && (
          <p className="sp-demo">A opção Feito sob pedido depende da atualização do Supabase.</p>
        )}
        <label hidden={madeToOrder} className={madeToOrder ? "!hidden" : undefined}>
          Quantidade em estoque
          <input
            name="stock"
            type="number"
            min={0}
            max={1000000}
            step={1}
            defaultValue={1}
            disabled={madeToOrder}
            required={!madeToOrder}
          />
        </label>
        <ProductMediaInput videoAvailable={videoAvailable} busy={busy} />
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
                  {brl.format(product.price_cents / 100)} ·{" "}
                  {product.made_to_order ? "Feito sob pedido" : product.stock + " em estoque"} ·{" "}
                  {product.moderation_blocked ? "Bloqueado pela moderação" : product.active ? activeProductStatus[storeStatus] : "Rascunho"}
                </span>
                {product.sale_price_cents != null && (
                  <p>{hasPromotionExpired(product)
                    ? "Promoção encerrada"
                    : "Preço promocional " + brl.format(product.sale_price_cents / 100)}</p>
                )}
                {editFulfillment && (
                  <details className="mt-2">
                    <summary className="sp-shop-link cursor-pointer">Editar entrega e retirada</summary>
                    <form className="sp-form" onSubmit={(event) => void saveFulfillment(event, product.id)}>
                      <FulfillmentField availability={editFulfillment} mode={product.fulfillment_mode} />
                      <button type="submit" className="sp-outline" disabled={busy}>Salvar modalidade</button>
                    </form>
                  </details>
                )}
                {videoAvailable && (
                  <details className="mt-2">
                    <summary className="sp-shop-link cursor-pointer">Editar mídia</summary>
                    <form className="sp-form" onSubmit={(event) => void replaceMedia(event, product)}>
                      {product.video_path && <p>O anúncio tem um vídeo com capa.</p>}
                      <ProductMediaInput videoAvailable={videoAvailable} busy={busy} />
                      <button type="submit" className="sp-outline" disabled={busy}>Salvar mídia</button>
                    </form>
                  </details>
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
                      made_to_order={product.made_to_order ?? false}
                      madeToOrderAvailable={products.data.madeToOrderAvailable ?? false}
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
                      onSubmit={(event) => void saveOffer(event, product.id, product.price_cents, product.promotion_expires_at)}
                    >
                      <OfferFields product={product} />
                      {products.data.dailyPromotionsAvailable && <DailyPromotionInputs product={product} />}
                      {products.data.promotionExpiryAvailable && <PromotionExpiryInput expiresAt={product.promotion_expires_at} />}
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
                disabled={busy || product.moderation_blocked}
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


function ProductMediaInput({ videoAvailable, busy }: { videoAvailable: boolean; busy: boolean }) {
  return (
    <label>
      {videoAvailable ? "Foto ou vídeo do produto" : "Foto do produto"}
      <input name="photo" type="file"
        accept={videoAvailable ? productMediaTypes : productPhotoTypes} disabled={busy} required />
      {videoAvailable && <small>Vídeo de até 8 segundos. A capa é gerada automaticamente e o vídeo fica sem áudio.</small>}
    </label>
  );
}
