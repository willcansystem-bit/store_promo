import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Clock3,
  ArrowUpRight,
  MapPin,
  Package,
  Search,
  Store as StoreIcon,
  Truck,
} from "lucide-react";
import { ChannelAvatar } from "@/components/giro/Brand";
import { MarketFrame } from "./MarketFrame";
import { getDemoCatalog, useDemoStores } from "@/lib/storepromo-demo";
import { brl, demo, readCatalog, searchKey, storeRegion } from "@/lib/storepromo";
import type { Product, Store } from "@/lib/storepromo";

const filters = [
  { value: "all", label: "Todos os produtos" },
  { value: "pickup", label: "Retirada na loja" },
  { value: "delivery", label: "Entrega" },
] as const;

type Filter = (typeof filters)[number]["value"];

function isCatalogSchemaMissing(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "PGRST205" || error.code === "42P01")
  );
}

function useCatalog() {
  const examples = useDemoStores();
  const live = useQuery({
    queryKey: ["storepromo", "catalog"],
    queryFn: readCatalog,
    enabled: !demo,
    retry: (failures, error) => failures < 3 && !isCatalogSchemaMissing(error),
  });
  const missingSchema = isCatalogSchemaMissing(live.error);
  const usingLocalExamples =
    missingSchema &&
    !live.data &&
    typeof window !== "undefined" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);

  return {
    ...live,
    missingSchema,
    usingLocalExamples,
    ...(demo || usingLocalExamples
      ? { data: getDemoCatalog(examples), isPending: false, isError: false }
      : {}),
  };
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
      [product.name, product.description, seller.name, storeRegion(seller)].join(" "),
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
        <LocalCatalogNotice catalog={catalog} />
        {store && (
          <div className="glass-post sp-store-intro rounded-3xl border">
            <ChannelAvatar channel={{ name: store.name, color: "#FF6A00" }} />
            <h1>{store.name}</h1>
            <span className="sp-location">
              <MapPin size={15} aria-hidden /> {storeRegion(store)}
            </span>
            <p>{store.description}</p>
            <PublicStoreAddress store={store} />
            <Availability store={store} />
            {demo && <p className="sp-demo">Loja demonstrativa</p>}
          </div>
        )}
        <section aria-label="Catálogo">
          {catalog.isPending ? (
            <p role="status">Carregando catálogo…</p>
          ) : catalog.isError ? (
            <CatalogError
              missingSchema={catalog.missingSchema}
              retry={() => void catalog.refetch()}
            />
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
    searchKey(
      [store.name, storeRegion(store), store.postal_code, store.description].join(" "),
    ).includes(term),
  );

  return (
    <MarketFrame>
      <main className="sp-container">
        <div className="sp-page-heading">
          <h1>Lojas</h1>
          {demo && <p className="sp-demo">Lojas demonstrativas</p>}
        </div>
        <LocalCatalogNotice catalog={catalog} />
        <div className="sp-catalog-controls">
          <SearchBox
            value={search}
            onChange={setSearch}
            label="Buscar lojas por nome, bairro ou cidade"
          />
        </div>
        <div className="sp-feed">
          {catalog.isPending ? (
            <p role="status">Carregando lojas…</p>
          ) : catalog.isError ? (
            <CatalogError
              missingSchema={catalog.missingSchema}
              retry={() => void catalog.refetch()}
            />
          ) : stores.length ? (
            stores.map((store) => (
              <article key={store.id} className="glass-post sp-card rounded-3xl border">
                <ChannelAvatar channel={{ name: store.name, color: "#FF6A00" }} />
                <div className="sp-card-content">
                  <h2>
                    <ShopLink store={store} />
                  </h2>
                  <span className="sp-location">
                    <MapPin size={15} aria-hidden /> {storeRegion(store)}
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

function PublicStoreAddress({ store }: { store: Store }) {
  const address =
    store.street && store.street_number
      ? [`${store.street}, ${store.street_number}`, store.address_complement]
          .filter(Boolean)
          .join(" · ")
      : "";
  const postalCode = store.postal_code?.replace(/^([0-9]{5})([0-9]{3})$/, "$1-$2");
  const directions = new URL("https://www.google.com/maps/dir/");
  directions.searchParams.set("api", "1");
  directions.searchParams.set(
    "destination",
    [store.street, store.street_number, storeRegion(store), postalCode, "Brasil"]
      .filter(Boolean)
      .join(", "),
  );

  return (
    <>
      {address && (
        <address className="grid gap-1 not-italic">
          <span>
            {address}
            {postalCode && ` · CEP ${postalCode}`}
          </span>
          <a
            className="sp-shop-link"
            href={directions.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            Como chegar <ArrowUpRight size={16} aria-hidden />
          </a>
        </address>
      )}
      {store.opening_hours && (
        <p className="sp-location">
          <Clock3 size={15} aria-hidden /> {store.opening_hours}
        </p>
      )}
    </>
  );
}

function LocalCatalogNotice({ catalog }: { catalog: ReturnType<typeof useCatalog> }) {
  if (!catalog.usingLocalExamples) return null;

  return (
    <p className="sp-demo">
      Catálogo demonstrativo. As tabelas do catálogo ainda não estão disponíveis no Supabase.{" "}
      <button type="button" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>
        {catalog.isFetching ? "Consultando Supabase…" : "Tentar catálogo conectado"}
      </button>
    </p>
  );
}

function CatalogError({ missingSchema, retry }: { missingSchema: boolean; retry: () => void }) {
  return (
    <p role="alert">
      {missingSchema
        ? "As tabelas do catálogo ainda não estão disponíveis no Supabase."
        : "Não foi possível carregar o catálogo."}{" "}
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
              <MapPin size={13} aria-hidden /> {storeRegion(store)}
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
