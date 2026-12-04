import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  MapPin,
  Package,
  Search,
  Store as StoreIcon,
  Truck,
} from "lucide-react";
import { ChannelAvatar } from "@/components/giro/Brand";
import { MarketFrame } from "./MarketFrame";
import { brl, demo, demoCatalog, readCatalog, searchKey } from "@/lib/storepromo";
import type { Product, Store } from "@/lib/storepromo";

const filters = [
  { value: "all", label: "Todos os produtos" },
  { value: "pickup", label: "Retirada na loja" },
  { value: "delivery", label: "Entrega" },
] as const;

type Filter = (typeof filters)[number]["value"];

function useCatalog() {
  return useQuery({
    queryKey: ["storepromo", "catalog"],
    queryFn: readCatalog,
    enabled: !demo,
    initialData: demo ? demoCatalog : undefined,
  });
}

export function Marketplace({ storeSlug }: { storeSlug?: string }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const catalog = useCatalog();
  const store = catalog.data?.stores.find((item) => item.slug === storeSlug);
  const stores = new Map(catalog.data?.stores.map((item) => [item.id, item]));
  const term = searchKey(search);
  const entries = (catalog.data?.products ?? []).flatMap((product) => {
    const seller = stores.get(product.store_id);
    if (
      !seller ||
      (storeSlug && seller.slug !== storeSlug) ||
      (filter !== "all" && !seller[filter])
    ) {
      return [];
    }
    const searchable = searchKey(
      [product.name, product.description, seller.name, seller.neighborhood].join(" "),
    );
    return searchable.includes(term) ? [{ product, seller }] : [];
  });

  return (
    <MarketFrame>
      <main className="sp-container">
        {storeSlug ? (
          <Link to="/lojas" className="sp-back">
            <ArrowLeft size={16} aria-hidden /> Voltar às lojas
          </Link>
        ) : (
          <div className="sp-page-heading">
            <h1>Vitrine de produtos</h1>
            {demo && <p className="sp-demo">Vitrine demonstrativa · Produtos e lojas de exemplo</p>}
          </div>
        )}
        {store && (
          <div className="glass-post sp-store-intro rounded-3xl border">
            <ChannelAvatar channel={{ name: store.name, color: "#FF6A00" }} />
            <h1>{store.name}</h1>
            <span className="sp-location">
              <MapPin size={15} aria-hidden /> {store.neighborhood}
            </span>
            <p>{store.description}</p>
            <Availability store={store} />
            {demo && <p className="sp-demo">Loja demonstrativa</p>}
          </div>
        )}
        <section aria-label="Catálogo">
          {catalog.isPending ? (
            <p role="status">Carregando catálogo…</p>
          ) : catalog.isError ? (
            <CatalogError retry={() => void catalog.refetch()} />
          ) : storeSlug && !store ? (
            <h1>Loja indisponível</h1>
          ) : (
            <>
              <div className="sp-catalog-controls">
                <SearchBox value={search} onChange={setSearch} label="Buscar produtos ou lojas" />
                {!store && (
                  <div className="sp-filters" role="group" aria-label="Filtrar por modalidade">
                    {filters.map(({ value, label }) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={filter === value}
                        onClick={() => setFilter(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="sp-feed">
                {entries.length ? (
                  entries.map(({ product, seller }) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      store={seller}
                      showStore={!store}
                    />
                  ))
                ) : (
                  <p role="status" className="sp-empty">
                    {search || filter !== "all"
                      ? "Nenhum produto corresponde aos filtros."
                      : "Nenhum produto publicado por enquanto."}
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </main>
    </MarketFrame>
  );
}

export function StoreDirectory() {
  const [search, setSearch] = useState("");
  const catalog = useCatalog();
  const term = searchKey(search);
  const stores = (catalog.data?.stores ?? []).filter((store) =>
    searchKey([store.name, store.neighborhood, store.description].join(" ")).includes(term),
  );

  return (
    <MarketFrame>
      <main className="sp-container">
        <div className="sp-page-heading">
          <h1>Lojas</h1>
          {demo && <p className="sp-demo">Lojas demonstrativas</p>}
        </div>
        <div className="sp-catalog-controls">
          <SearchBox value={search} onChange={setSearch} label="Buscar lojas por nome ou bairro" />
        </div>
        <div className="sp-feed">
          {catalog.isPending ? (
            <p role="status">Carregando lojas…</p>
          ) : catalog.isError ? (
            <CatalogError retry={() => void catalog.refetch()} />
          ) : stores.length ? (
            stores.map((store) => (
              <article key={store.id} className="glass-post sp-card rounded-3xl border">
                <ChannelAvatar channel={{ name: store.name, color: "#FF6A00" }} />
                <div className="sp-card-content">
                  <h2>
                    <ShopLink store={store} />
                  </h2>
                  <span className="sp-location">
                    <MapPin size={15} aria-hidden /> {store.neighborhood}
                  </span>
                  <p>{store.description}</p>
                  <Availability store={store} />
                </div>
              </article>
            ))
          ) : (
            <p role="status" className="sp-empty">
              {search
                ? "Nenhuma loja corresponde à busca."
                : "Nenhuma loja publicada por enquanto."}
            </p>
          )}
        </div>
      </main>
    </MarketFrame>
  );
}

function CatalogError({ retry }: { retry: () => void }) {
  return (
    <p role="alert">
      Não foi possível carregar o catálogo.{" "}
      <button type="button" onClick={retry}>
        Tentar novamente
      </button>
    </p>
  );
}

function SearchBox({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="sp-search">
      <Search size={19} aria-hidden />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function ShopLink({ store }: { store: Store }) {
  return (
    <Link className="sp-shop-link" to="/lojas/$slug" params={{ slug: store.slug }}>
      {store.name} <ArrowUpRight size={15} aria-hidden />
    </Link>
  );
}

function ProductCard({
  product,
  store,
  showStore,
}: {
  product: Product;
  store: Store;
  showStore: boolean;
}) {
  return (
    <article className="glass-post sp-card rounded-3xl border">
      {showStore && <ChannelAvatar channel={{ name: store.name, color: "#FF6A00" }} />}
      <div className="sp-card-content">
        {showStore && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <ShopLink store={store} />
            <span className="sp-location">
              <MapPin size={13} aria-hidden /> {store.neighborhood}
            </span>
          </div>
        )}
        <h3>{product.name}</h3>
        <p>{product.description}</p>
        <div className="sp-card-image">
          {product.image_url ? (
            <img src={product.image_url} alt="" loading="lazy" />
          ) : (
            <Package size={40} aria-hidden />
          )}
        </div>
        <strong>{brl.format(product.price_cents / 100)}</strong>
        {!product.stock && <p>Sem estoque</p>}
        <Availability store={store} />
      </div>
    </article>
  );
}

function Availability({ store }: { store: Store }) {
  return (
    <div className="sp-availability">
      {store.pickup && (
        <span>
          <StoreIcon size={15} aria-hidden /> Retirada
        </span>
      )}
      {store.delivery && (
        <span>
          <Truck size={16} aria-hidden /> Entrega
        </span>
      )}
    </div>
  );
}
