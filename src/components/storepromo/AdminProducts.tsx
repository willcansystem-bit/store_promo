import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  brl,
  productPhotoBucket,
  productVideoBucket,
  storepromoClient,
  type ModeratedProduct,
} from "@/lib/storepromo";

const limit = 12;

export function AdminProducts({ userId }: { userId: string }) {
  const cache = useQueryClient();
  const [blocked, setBlocked] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const prefix = ["storepromo", "admin-products", userId];
  const products = useQuery({
    queryKey: [...prefix, blocked, search, page],
    gcTime: 0,
    queryFn: async () => {
      const start = page * limit;
      const { data, error } = await storepromoClient()
        .rpc("storepromo_admin_products", { p_blocked: blocked, p_search: search })
        .order("store_name")
        .order("name")
        .order("id")
        .range(start, start + limit);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function moderate(product: ModeratedProduct, reason: string) {
    if (busy) return;
    if (reason.length < 3) {
      setMessage("Informe um motivo com pelo menos 3 caracteres.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await storepromoClient().rpc("storepromo_moderate_product", {
        p_id: product.id,
        p_revision: product.revision,
        p_blocked: !blocked,
        p_reason: reason,
      });
      if (error) {
        setMessage(
          error.code === "40001"
            ? "O anúncio mudou. Confira os dados antes de decidir novamente."
            : "Não foi possível concluir a moderação.",
        );
      } else {
        setMessage(
          blocked
            ? "Produto liberado como rascunho. A loja já pode republicá-lo."
            : "Produto bloqueado e retirado da vitrine.",
        );
        if (products.data?.length === 1 && page > 0) setPage(page - 1);
        for (const key of ["admin-metrics", "catalog", "merchant-products"]) {
          void cache.invalidateQueries({ queryKey: ["storepromo", key] });
        }
      }
    } catch {
      setMessage("Não foi possível confirmar a decisão. Confira a lista atualizada.");
    } finally {
      await cache.invalidateQueries({ queryKey: prefix });
      setBusy(false);
    }
  }

  return (
    <section className="sp-form">
      <h2>Moderação de produtos</h2>
      <div className="sp-filters" role="group" aria-label="Estado dos produtos">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            disabled={busy}
            aria-pressed={blocked === value}
            onClick={() => {
              setBlocked(value);
              setPage(0);
              setMessage("");
            }}
          >
            {value ? "Bloqueados" : "Publicados"}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const term = String(new FormData(event.currentTarget).get("search") ?? "").trim();
          setSearch(term);
          setPage(0);
          setMessage("");
          if (page === 0 && term === search) void products.refetch();
        }}
      >
        <input
          className="min-w-0 flex-1"
          type="search"
          name="search"
          placeholder="Produto ou loja"
          aria-label="Produto ou loja"
          disabled={busy}
          maxLength={140}
        />
        <button className="sp-outline" disabled={busy}>
          Buscar
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      {products.isPending ? (
        <p>Carregando produtos…</p>
      ) : products.isError ? (
        <p role="alert">
          Não foi possível consultar os produtos.{" "}
          <button onClick={() => void products.refetch()}>Tentar novamente</button>
        </p>
      ) : !products.data.length ? (
        <p>Nenhum produto encontrado.</p>
      ) : (
        <ul className="space-y-3">
          {products.data.slice(0, limit).map((product) => (
            <li
              key={product.id + ":" + product.revision}
              className="space-y-2 rounded-2xl border border-border p-3 [overflow-wrap:anywhere]"
            >
              <p className="text-sm">{product.store_name}</p>
              <h3 className="font-semibold">
                {product.name} · {brl.format(product.price_cents / 100)}
              </h3>
              {product.image_path && (
                <img
                  className="max-h-60 w-full object-contain"
                  loading="lazy"
                  alt={product.name}
                  src={
                    storepromoClient()
                      .storage.from(productPhotoBucket)
                      .getPublicUrl(product.image_path).data.publicUrl
                  }
                />
              )}
              {product.video_path && (
                <video
                  className="max-h-60 w-full"
                  controls
                  preload="none"
                  src={
                    storepromoClient()
                      .storage.from(productVideoBucket)
                      .getPublicUrl(product.video_path).data.publicUrl
                  }
                />
              )}
              <p>{product.description}</p>
              {blocked && <p>Motivo do bloqueio — {product.reason}</p>}
              <details>
                <summary className="cursor-pointer font-semibold">
                  {blocked ? "Liberar produto" : "Bloquear produto"}
                </summary>
                <form
                  className="sp-form mt-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void moderate(
                      product,
                      String(new FormData(event.currentTarget).get("reason") ?? "").trim(),
                    );
                  }}
                >
                  <p>
                    {blocked
                      ? "A loja precisará publicar o anúncio novamente."
                      : "O anúncio sairá da vitrine e a loja não poderá republicá-lo até a liberação."}
                  </p>
                  <label>
                    Motivo interno
                    <textarea
                      name="reason"
                      required
                      minLength={3}
                      maxLength={500}
                      disabled={busy}
                    />
                  </label>
                  <button disabled={busy} className="sp-button">
                    {blocked ? "Confirmar liberação" : "Confirmar bloqueio"}
                  </button>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-between">
        <button disabled={busy || !page} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>Página {page + 1}</span>
        <button
          disabled={busy || (products.data?.length ?? 0) <= limit}
          onClick={() => setPage(page + 1)}
        >
          Próxima
        </button>
      </div>
    </section>
  );
}
