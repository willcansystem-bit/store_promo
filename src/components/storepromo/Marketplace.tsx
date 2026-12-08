import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Clock3,
  ArrowUpRight,
  House,
  LayoutGrid,
  Map as MapIcon,
  Shapes,
  Sparkles,
  Tag,
  Ticket,
  Utensils,
  Wrench,
  MapPin,
  Package,
  Search,
  Store as StoreIcon,
  Truck,
} from "lucide-react";
import { ChannelAvatar } from "@/components/giro/Brand";
import { MarketFrame } from "./MarketFrame";
import { StoreLoyalty } from "./StoreLoyalty";
import { useCheckoutStore } from "@/lib/storepromo-checkout";
import { ProductCheckout } from "./Checkout";
import { getDemoCatalog, useDemoStores } from "@/lib/storepromo-demo";
import { brl, demo, readCatalog, searchKey, storeRegion } from "@/lib/storepromo";
import type { Product, Store } from "@/lib/storepromo";
import { getDailyPromotionBadge, getProductOffer, productCategories, promotionDay } from "@/lib/storepromo-offers";
import type { ProductCategory } from "@/lib/storepromo-offers";

const filters = [
  { value: "all", label: "Todos", accessibleLabel: "Todos os produtos" },
  { value: "pickup", label: "Retirada", accessibleLabel: "Retirada na loja" },
  { value: "delivery", label: "Entrega", accessibleLabel: "Entrega" },
] as const;

type Filter = (typeof filters)[number]["value"];

const categoryIcons = {
  gastronomia: Utensils,
  casa: House,
  turismo: MapIcon,
  experiencias: Ticket,
  beleza: Sparkles,
  servicos: Wrench,
  outros: Shapes,
};

const categoryOptions = Object.keys(productCategories) as ProductCategory[];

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

export function Marketplace({
  storeSlug,
  targetProduct = "",
}: { storeSlug?: string; targetProduct?: string }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState<ProductCategory | null>(null);
  const [offersOnly, setOffersOnly] = useState(false);
  const [day, setDay] = useState(promotionDay);
  useEffect(() => {
    const timer = window.setInterval(() => setDay(promotionDay()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const catalog = useCatalog();
  const store = catalog.data?.stores.find((item) => item.slug === storeSlug);
  const checkoutStore = useCheckoutStore(Boolean(store) && !catalog.usingLocalExamples);
  const stores = new Map(catalog.data?.stores.map((item) => [item.id, item]));
  const term = searchKey(search);
  const catalogEntries = (catalog.data?.products ?? []).flatMap((product) => {
    const seller = stores.get(product.store_id);
    if (!seller || (storeSlug && seller.slug !== storeSlug)) return [];
    return [{ product, seller, offer: getProductOffer(product), promotionBadge: getDailyPromotionBadge(product, day) }];
  });
  const categories = categoryOptions.filter((option) =>
    catalogEntries.some(({ product }) => product.category === option),
  );
  const selectedCategory = category && categories.includes(category) ? category : null;
  const hasOffers = catalogEntries.some(({ offer, promotionBadge }) => Boolean(offer || promotionBadge));
  const filterOffers = offersOnly && hasOffers;
  const deliveryFilter = storeSlug ? "all" : filter;
  const matches = catalogEntries.filter(({ product, seller, offer, promotionBadge }) => {
    if (deliveryFilter !== "all" && !seller[deliveryFilter]) return false;
    if (selectedCategory && selectedCategory !== product.category) return false;
    if (filterOffers && !offer && !promotionBadge) return false;
    return searchKey(
      [
        product.name,
        product.description,
        ...(product.variants ?? []).map((variant) => variant.name),
        seller.name,
        storeRegion(seller),
        product.category ? productCategories[product.category] : "",
      ].join(" "),
    ).includes(term);
  });
  const available = matches
    .filter(({ product }) => product.made_to_order || product.stock > 0)
    .sort((a, b) => Number(Boolean(b.promotionBadge || b.offer)) - Number(Boolean(a.promotionBadge || a.offer)));
  const soldOut = matches.filter(({ product }) => !product.made_to_order && product.stock <= 0);
  const filtered = Boolean(term || deliveryFilter !== "all" || selectedCategory || filterOffers);

  return (
    <MarketFrame>
      <main className="sp-container">
        {storeSlug ? (
          <Link to="/lojas" className="sp-back">
            <ArrowLeft size={16} aria-hidden /> Voltar às lojas
          </Link>
        ) : (
          <div className="sp-hero">
            <div className="sp-hero-content">
              <h1>Descubra lojas locais</h1>
              <Link to="/lojas" className="sp-hero-link">
                Ver lojas <ArrowUpRight size={16} aria-hidden />
              </Link>
              {demo && <p className="sp-demo">Vitrine demonstrativa</p>}
            </div>
            <img
              className="sp-hero-image"
              src="/storepromo/vitrine.webp"
              alt=""
              width={1200}
              height={800}
              fetchPriority="high"
            />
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
            <StoreLoyalty store={store} example={demo || catalog.usingLocalExamples} />
            {demo && <p className="sp-demo">Loja demonstrativa</p>}
          </div>
        )}
        <section aria-label="Catálogo">
          {catalog.isPending ? (
            <p className="sp-catalog-status" role="status">Carregando catálogo…</p>
          ) : catalog.isError ? (
            <CatalogError
              missingSchema={catalog.missingSchema}
              retry={() => void catalog.refetch()}
            />
          ) : storeSlug && !store ? (
            <h1 className="sp-catalog-status">Loja indisponível</h1>
          ) : (
            <>
              <div className="sp-catalog-controls">
                <SearchBox value={search} onChange={setSearch} label="Buscar produtos ou lojas" />
                {categories.length > 0 && (
                  <div className="sp-categories" role="group" aria-label="Categorias">
                    <button
                      type="button"
                      aria-pressed={!selectedCategory}
                      onClick={() => setCategory(null)}
                    >
                      <LayoutGrid size={17} aria-hidden /> Todas
                    </button>
                    {categories.map((option) => {
                      const Icon = categoryIcons[option];
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selectedCategory === option}
                          onClick={() => setCategory(option)}
                        >
                          <Icon size={17} aria-hidden /> {productCategories[option]}
                        </button>
                      );
                    })}
                  </div>
                )}
                {(!store || hasOffers) && (
                  <div className="sp-filters" role="group" aria-label="Filtros de produtos">
                    {hasOffers && (
                      <button
                        type="button"
                        aria-pressed={filterOffers}
                        onClick={() => setOffersOnly((value) => !value)}
                      >
                        <Tag size={15} aria-hidden /> Só ofertas
                      </button>
                    )}
                    {!store &&
                      filters.map(({ value, label, accessibleLabel }) => (
                        <button
                          key={value}
                          type="button"
                          aria-label={accessibleLabel}
                          aria-pressed={filter === value}
                          onClick={() => setFilter(value)}
                        >
                          {label}
                        </button>
                      ))}
                  </div>
                )}
              </div>
              {!matches.length && (
                <p role="status" className="sp-empty">
                  {filtered
                    ? "Nenhum produto corresponde aos filtros."
                    : "Nenhum produto publicado por enquanto."}
                </p>
              )}
              {available.length > 0 && (
                <ProductGrid
                  entries={available}
                  showStore={!store}
                  checkoutStore={checkoutStore ?? null}
                  targetProduct={targetProduct}
                />
              )}
              {soldOut.length > 0 && (
                <section className="sp-catalog-section" aria-label="Produtos esgotados">
                  <h2>Esgotados</h2>
                  <ProductGrid entries={soldOut} showStore={!store} targetProduct={targetProduct} />
                </section>
              )}
            </>
          )}
        </section>
        {!storeSlug && (
          <aside className="glass-post sp-partner rounded-3xl border">
            <h2>Tem uma loja?</h2>
            <Link to="/vender" className="sp-shop-link">
              Venda no StorePromo <ArrowUpRight size={16} aria-hidden />
            </Link>
          </aside>
        )}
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
        <div className="sp-feed sp-stores-grid">
          {catalog.isPending ? (
            <p className="sp-catalog-status" role="status">Carregando lojas…</p>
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
    <p className="sp-catalog-notice">
      Catálogo demonstrativo. As tabelas do catálogo ainda não estão disponíveis no Supabase.{" "}
      <button type="button" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>
        {catalog.isFetching ? "Consultando Supabase…" : "Tentar catálogo conectado"}
      </button>
    </p>
  );
}

function CatalogError({ missingSchema, retry }: { missingSchema: boolean; retry: () => void }) {
  return (
    <p className="sp-catalog-status" role="alert">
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

function ShopLink({
  store,
  className = "sp-shop-link",
  productId,
}: { store: Store; className?: string; productId?: string }) {
  return (
    <Link
      className={className}
      to="/lojas/$slug"
      params={{ slug: store.slug }}
      hash={productId ? productAnchor(productId) : ""}
      hashScrollIntoView={false}
    >
      {store.name} <ArrowUpRight size={15} aria-hidden />
    </Link>
  );
}

function productAnchor(id: string) {
  return "produto-" + id;
}

type CatalogEntry = {
  product: Product;
  seller: Store;
  offer: ReturnType<typeof getProductOffer>;
  promotionBadge: string | null;
};

function ProductGrid({
  entries,
  showStore,
  checkoutStore,
  targetProduct,
}: {
  entries: CatalogEntry[];
  showStore: boolean;
  checkoutStore?: string | null;
  targetProduct: string;
}) {
  return (
    <div className="sp-feed sp-product-grid">
      {entries.map(({ product, seller, offer, promotionBadge }) => (
        <ProductCard
          key={product.id}
          product={product}
          store={seller}
          offer={offer}
          promotionBadge={promotionBadge}
          showStore={showStore}
          selected={!showStore && productAnchor(product.id) === targetProduct}
          canCheckout={seller.id === checkoutStore && seller.pickup}
        />
      ))}
    </div>
  );
}

function ProductCard({
  product,
  store,
  showStore,
  offer,
  promotionBadge,
  selected,
  canCheckout,
}: {
  product: Product;
  store: Store;
  showStore: boolean;
  offer: CatalogEntry["offer"];
  promotionBadge: CatalogEntry["promotionBadge"];
  selected: boolean;
  canCheckout: boolean;
}) {
  const variants = product.variants ?? [];
  const soldOut = !product.made_to_order && product.stock <= 0;
  const card = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!selected) return;
    const frame = window.requestAnimationFrame(() => {
      card.current?.focus({ preventScroll: true });
      card.current?.scrollIntoView?.({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selected]);

  return (
    <article
      ref={card}
      id={productAnchor(product.id)}
      tabIndex={showStore ? undefined : -1}
      className="glass-post sp-product-card"
      data-offer={offer || promotionBadge ? "true" : undefined}
      data-catalog={showStore ? "true" : undefined}
    >
      <div className={`sp-card-image${soldOut ? " sp-product-sold" : ""}`}>
        {product.image_url ? (
          <img src={product.image_url} alt="" loading="lazy" />
        ) : (
          <Package size={40} aria-hidden />
        )}
        {soldOut && <span className="sp-offer-badge sp-stock-badge">Sem estoque</span>}
        {promotionBadge ? (
          <span className="sp-offer-badge">{promotionBadge}</span>
        ) : offer && (
          <span className="sp-offer-badge">
            {offer.percent ? `${offer.percent}% de desconto` : "Oferta"}
          </span>
        )}
      </div>
      <div className="sp-card-content">
        <div className="sp-product-heading">
          <h3>{product.name}</h3>
          <div className="sp-product-price">
            <strong>{brl.format((offer?.price ?? product.price_cents) / 100)}</strong>
            {offer && (
              <s aria-label={`Preço normal ${brl.format(product.price_cents / 100)}`}>
                {brl.format(product.price_cents / 100)}
              </s>
            )}
          </div>
        </div>
        <p className="sp-product-description">{product.description}</p>
        {product.made_to_order && <p className="font-semibold">Feito sob pedido</p>}
        {variants.length > 0 && (
          <details className="relative z-[3] w-fit max-w-full">
            <summary className="sp-shop-link cursor-pointer">Ver opções</summary>
            <ul className="mt-2 grid gap-1">
              {variants.map((variant) => (
                <li key={variant.id}>
                  {variant.name}
                  {!product.made_to_order && (variant.stock > 0 ? " · Disponível" : " · Esgotada")}
                </li>
              ))}
            </ul>
          </details>
        )}
        <Availability store={store} />
        {showStore && (
          <footer className="sp-product-footer">
            <span className="sp-location">
              <MapPin size={13} aria-hidden /> {storeRegion(store)}
            </span>
            <ShopLink store={store} productId={product.id} className="sp-product-action sp-product-ad-link" />
          </footer>
        )}
        {!showStore && !soldOut && !product.made_to_order && (
          <ProductCheckout product={product} shop={store} enabled={canCheckout} />
        )}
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
