import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Clock3,
  ArrowUpRight,
  House,
  Bookmark,
  LayoutGrid,
  Map as MapIcon,
  Shapes,
  Sparkles,
  SlidersHorizontal,
  Tag,
  Ticket,
  Utensils,
  Wrench,
  MapPin,
  Ellipsis,
  Package,
  Play,
  Search,
  Store as StoreIcon,
  Truck,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StoreAvatar } from "./StoreAvatar";
import { RememberedGoogleAccounts } from "./RememberedGoogleAccounts";
import { MarketFrame } from "./MarketFrame";
import { useFavorites } from "./useFavorites";
import { useProductLikes } from "./useProductLikes";
import { StoreLoyalty } from "./StoreLoyalty";
import { useCheckoutStore } from "@/lib/storepromo-checkout";
import { ProductCheckout } from "./Checkout";
import { ProductVideo } from "./ProductVideo";
import { ReelActions } from "./ReelActions";
import { brl, demo, productAvailability, searchKey, storeRegion } from "@/lib/storepromo";
import { isCatalogSchemaMissing, useCatalog } from "./useCatalog";
import { CartProductAction } from "./CartProductAction";
import { MessageProductLink } from "./ProductMessages";
import { MarketLocation, marketCity, useMarketLocation } from "./MarketLocation";
import { useSoldCounts } from "./useSoldCounts";
import type { Product, Store } from "@/lib/storepromo";
import { getDailyPromotionBadge, getProductOffer, nextPromotionDay, productCategories, promotionDay } from "@/lib/storepromo-offers";
import type { ProductCategory } from "@/lib/storepromo-offers";
import { recommendProducts } from "@/lib/storepromo-recommendations";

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
const recommendationCategoryKey = "storepromo:preferred-category";

function saveRecommendationCategory(value: ProductCategory | null) {
  try {
    if (value) window.sessionStorage.setItem(recommendationCategoryKey, value);
    else window.sessionStorage.removeItem(recommendationCategoryKey);
  } catch {
    // Browsing categories still works when session storage is unavailable.
  }
}

function usePromotionClock(products: Product[] | undefined) {
  const [now, setNow] = useState(Date.now);
  const current = Math.max(now, Date.now());
  const nextDay = nextPromotionDay(current);
  let next = nextDay ? Date.parse(nextDay) : current + 60_000;
  for (const product of products ?? []) {
    if (!product.promotion_expires_at) continue;
    const expiry = Date.parse(product.promotion_expires_at);
    if (expiry > current && expiry < next) next = expiry;
  }

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setTimeout(refresh, Math.max(1, next - Date.now()));
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [next, now]);

  return { now: current, day: promotionDay(new Date(current)) };
}

function catalogEntry(product: Product, seller: Store, { now, day }: { now: number; day: string }): CatalogEntry {
  return {
    product,
    seller,
    offer: getProductOffer(product, now),
    promotionBadge: getDailyPromotionBadge(product, day, now),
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const catalog = useCatalog(!storeSlug);
  const city = useMarketLocation();
  const filteringCity = !storeSlug && (catalog.data?.stores.some((seller) => marketCity(seller) === city) ?? false);
  const clock = usePromotionClock(catalog.data?.products);
  const productFavorites = useFavorites("product");
  const favorites = catalog.usingLocalExamples ? undefined : productFavorites;
  const store = catalog.data?.stores.find((item) => item.slug === storeSlug);
  const checkoutStore = useCheckoutStore(Boolean(store) && !catalog.usingLocalExamples);
  const stores = new Map(catalog.data?.stores.map((item) => [item.id, item]));
  const term = searchKey(search);
  const catalogEntries = (catalog.data?.products ?? []).flatMap((product) => {
    const seller = stores.get(product.store_id);
    if (!seller || (storeSlug && seller.slug !== storeSlug)) return [];
    return [catalogEntry(product, seller, clock)];
  });
  const categories = categoryOptions.filter((option) =>
    catalogEntries.some(({ product }) => product.category === option),
  );
  const selectedCategory = category && categories.includes(category) ? category : null;
  const hasOffers = catalogEntries.some(({ offer, promotionBadge }) => Boolean(offer || promotionBadge));
  const filterOffers = offersOnly && hasOffers;
  const deliveryFilter = storeSlug ? "all" : filter;
  const matches = catalogEntries.filter(({ product, seller, offer, promotionBadge }) => {
    if (filteringCity && marketCity(seller) !== city) return false;
    if (deliveryFilter !== "all" && !productAvailability(seller, product)[deliveryFilter]) return false;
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
  const available = storeSlug
    ? matches.filter(({ product }) => product.made_to_order || product.stock > 0)
        .sort((a, b) => Number(Boolean(b.promotionBadge || b.offer)) - Number(Boolean(a.promotionBadge || a.offer))
          || a.product.name.localeCompare(b.product.name, "pt-BR"))
    : matches.sort((a, b) => (Date.parse(b.product.published_at ?? "") || 0) - (Date.parse(a.product.published_at ?? "") || 0)).slice(0, 20);
  const soldOut = storeSlug
    ? matches.filter(({ product }) => !product.made_to_order && product.stock <= 0)
        .sort((a, b) => a.product.name.localeCompare(b.product.name, "pt-BR"))
    : [];
  const usingFilters = Boolean(deliveryFilter !== "all" || selectedCategory || filterOffers);
  const filtered = Boolean(term) || usingFilters || filteringCity;

  return (
    <MarketFrame inStoreSection={Boolean(storeSlug)}>
      <main className={storeSlug ? "sp-container" : "sp-container sp-local-market"}>
        {!storeSlug && (
          <Link to="/vender" className="sp-partner">
            <span className="sp-partner-icon"><StoreIcon size={20} aria-hidden /></span>
            <span className="sp-partner-copy">
              <strong>Tem uma loja?</strong>{" "}
              <span>Venda no StorePromo</span>
            </span>
            <ArrowUpRight size={19} aria-hidden />
          </Link>
        )}
        {storeSlug ? (
          <Link to="/lojas" className="sp-back">
            <ArrowLeft size={16} aria-hidden /> Voltar às lojas
          </Link>
        ) : (
          <div className="sp-marketplace-heading">
            <div>
              <h1>Lojas locais</h1>
              {demo && <p className="sp-demo">Vitrine demonstrativa</p>}
            </div>
            <Link to="/lojas" className="sp-storefront-action">
              <StoreIcon size={17} aria-hidden /> <span>Ver lojas</span>
            </Link>
          </div>
        )}
        <LocalCatalogNotice catalog={catalog} />
        {!storeSlug && <MarketLocation stores={catalog.data?.stores ?? []} compact />}
        {store && (
          <div className="glass-post sp-store-intro rounded-3xl border">
            <StoreAvatar store={store} />
            {catalog.usingLocalExamples ? <h1>{store.name}</h1> : <StoreProfileHeading store={store} />}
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
          ) : catalog.isError && (storeSlug || !catalog.data) ? (
            <CatalogError
              missingSchema={catalog.missingSchema}
              retry={() => void catalog.refetch()}
            />
          ) : storeSlug && !store ? (
            <h1 className="sp-catalog-status">Loja indisponível</h1>
          ) : (
            <>
              <div className={storeSlug ? undefined : "sp-storefront-controls"}>
                <div className={storeSlug ? undefined : "sp-local-search"}>
                  <SearchBox value={search} onChange={setSearch} label="Buscar produtos" />
                  {!storeSlug && (
                    <div className="sp-storefront-toolbar">
                      <button
                        type="button"
                        className="sp-storefront-action"
                        aria-expanded={filtersOpen}
                        aria-controls={filtersId}
                        onClick={() => setFiltersOpen((open) => !open)}
                      >
                        <SlidersHorizontal size={18} aria-hidden />
                        <span>{usingFilters ? "Filtros ativos" : "Filtros"}</span>
                      </button>
                      <Link to="/produtos-favoritos" className="sp-storefront-action" data-storepromo-auth="">
                        <Bookmark size={18} aria-hidden="true" /> <span>Favoritos</span>
                      </Link>
                    </div>
                  )}
                </div>
                {favorites && <FavoriteFeedback favorites={favorites} />}
                <div
                  id={filtersId}
                  className={storeSlug ? undefined : "sp-storefront-filters"}
                  hidden={!storeSlug && !filtersOpen}
                >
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
                            onClick={() => {
                              setCategory(option);
                              if (!storeSlug) saveRecommendationCategory(option);
                            }}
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
                  favorites={favorites}
                  showStore={!store}
                  checkoutStore={checkoutStore ?? null}
                  targetProduct={targetProduct}
                  compact={!storeSlug}
                />
              )}
              {soldOut.length > 0 && (
                <section className="sp-catalog-section" aria-label="Produtos esgotados">
                  <h2>Esgotados</h2>
                  <ProductGrid entries={soldOut} showStore={!store} targetProduct={targetProduct} favorites={favorites} />
                </section>
              )}
            </>
          )}
        </section>
      </main>
    </MarketFrame>
  );
}

export function Promo() {
  const [preferredCategory, setPreferredCategory] = useState<ProductCategory | null>(null);
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(recommendationCategoryKey);
      setPreferredCategory(categoryOptions.find((option) => option === saved) ?? null);
    } catch {
      // Continue with the catalog recommendations when storage is unavailable.
    }
  }, []);
  const catalog = useCatalog();
  const clock = usePromotionClock(catalog.data?.products);
  const stores = new Map(catalog.data?.stores.map((store) => [store.id, store]));
  const entries = (catalog.data?.products ?? []).flatMap((product) => {
    const store = stores.get(product.store_id);
    if (!store) return [];
    const entry = catalogEntry(product, store, clock);
    return entry.offer || entry.promotionBadge ? [entry] : [];
  });
  const favorites = useFavorites("product");
  const localLikes = demo || catalog.usingLocalExamples;
  const likes = useProductLikes(entries.map(({ product }) => product.id), favorites.viewerId, !localLikes);
  const counts = new Map(likes.query.data?.map((like) => [like.product_id, like]));
  const soldCounts = useSoldCounts(entries.map(({ product }) => product.id));
  const recommendations = recommendProducts(entries, preferredCategory);
  const recommendedIds = new Set(recommendations.map(({ product }) => product.id));
  const feed = [...recommendations, ...entries.filter(({ product }) => !recommendedIds.has(product.id))];

  return (
    <MarketFrame immersive>
      <main className="sp-product-reel" aria-label="Promo" tabIndex={0}>
        {catalog.isPending ? (
          <p className="sp-container sp-catalog-status" role="status">Carregando produtos…</p>
        ) : catalog.isError ? (
          <div className="sp-container">
            <CatalogError missingSchema={catalog.missingSchema} retry={() => void catalog.refetch()} />
          </div>
        ) : feed.length ? (
          feed.map(({ product, seller, offer, promotionBadge }, index) => {
            const productLikes = counts.get(product.id);
            const available = productAvailability(seller, product);
            const anchor = productAnchor(product.id);
            const productPath = `/lojas/${encodeURIComponent(seller.slug)}#${encodeURIComponent(anchor)}`;
            return (
              <article
                key={product.id}
                className="sp-reel-product"
                aria-labelledby={`reel-${product.id}`}
              >
                <div className="glass-post sp-reel-card">
                  <div className="sp-reel-media">
                    {product.image_url ? (
                      <img
                        className="sp-reel-image"
                        src={product.image_url}
                        alt={product.name}
                        loading={index === 0 ? "eager" : "lazy"}
                        decoding="async"
                      />
                    ) : (
                      <Package size={48} aria-hidden />
                    )}
                  </div>
                  <div className="sp-reel-details">
                    {(demo || catalog.usingLocalExamples) && <p>Produto demonstrativo</p>}
                    {recommendedIds.has(product.id) && <p className="sp-reel-recommendation"><Sparkles size={14} aria-hidden /> Indicação</p>}
                    {index === 0 && preferredCategory && recommendations.length > 0 && (
                      <button type="button" className="sp-reel-preference" onClick={() => {
                        saveRecommendationCategory(null);
                        setPreferredCategory(null);
                      }}>Limpar preferência</button>
                    )}
                    <h2 id={`reel-${product.id}`}>{product.name}</h2>
                    <div className="sp-reel-price">
                      <strong>{brl.format((offer?.price ?? product.price_cents) / 100)}</strong>
                      {offer && (
                        <s aria-label={`Preço normal ${brl.format(product.price_cents / 100)}`}>
                          {brl.format(product.price_cents / 100)}
                        </s>
                      )}
                    </div>
                    <SoldQuantity count={soldCounts.get(product.id)} />
                    <Availability store={available} />
                    {promotionBadge && <p>{promotionBadge}</p>}
                    {product.made_to_order && <p>Feito sob pedido</p>}
                    {product.video_path && <ProductVideo path={product.video_path} />}
                    <ShopLink store={seller} productId={product.id} className="sp-reel-link" />
                    {!catalog.usingLocalExamples && (favorites.query.isError || favorites.mutation.variables?.id === product.id) && (
                      <FavoriteFeedback favorites={favorites} />
                    )}
                    <div className="sp-reel-controls">
                      <ReelActions
                        productId={product.id}
                        title={product.name}
                        productPath={productPath}
                        favorite={!catalog.usingLocalExamples && (
                          <FavoriteButton id={product.id} name={product.name} favorites={favorites} />
                        )}
                        remoteLike={localLikes ? undefined : {
                          liked: productLikes?.liked ?? false,
                          count: productLikes?.likes_count,
                          disabled: likes.mutation.isPending || (favorites.viewerId !== null && !productLikes),
                          failed: likes.mutation.isError && likes.mutation.variables?.id === product.id,
                          toggle: (liked) => {
                            if (favorites.viewerId) likes.mutation.mutate({ id: product.id, liked });
                          },
                        }}
                      />
                      {!catalog.usingLocalExamples && !product.made_to_order && product.stock > 0 && (available.pickup || available.delivery) && (
                        <CartProductAction product={product} showLabel />
                      )}
                      <Link
                        className={product.made_to_order
                          ? "sp-product-action sp-reel-buy"
                          : "sp-product-action sp-reel-buy sp-purchase-action"}
                        data-storepromo-auth={product.made_to_order ? undefined : ""}
                        to="/lojas/$slug"
                        params={{ slug: seller.slug }}
                        hash={anchor}
                        hashScrollIntoView={false}
                      >
                        {product.made_to_order ? "Ver opções na loja" : "Comprar agora"}
                        <ArrowUpRight size={16} aria-hidden />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        ) : (
          <p className="sp-container sp-catalog-status" role="status">Nenhuma promoção disponível no momento.</p>
        )}
      </main>
    </MarketFrame>
  );
}

function FavoriteCollectionsHeader({ collection }: { collection: "store" | "product" }) {
  return (
    <div className="sp-page-heading">
      <div className="sp-store-heading">
        <h1>Favoritos</h1>
        {collection === "store" ? (
          <Link to="/lojas" className="sp-shop-link">Ver lojas</Link>
        ) : (
          <Link to="/" className="sp-shop-link">Ver produtos</Link>
        )}
      </div>
      <nav className="sp-favorite-collections" aria-label="Coleções de favoritos">
        <Link to="/lojas-favoritas" activeOptions={{ exact: true, includeSearch: false }}>
          <StoreIcon size={16} aria-hidden="true" /> Lojas favoritas
        </Link>
        <Link to="/produtos-favoritos" activeOptions={{ exact: true, includeSearch: false }}>
          <Package size={16} aria-hidden="true" /> Produtos favoritos
        </Link>
      </nav>
    </div>
  );
}

function FavoritesSignIn({ collection }: { collection: "store" | "product" }) {
  return (
    <div className="grid gap-3">
      <div className="glass-post sp-form-panel rounded-3xl border">
        <p>{collection === "store" ? "Entre para ver suas lojas favoritas." : "Entre para ver seus produtos favoritos."}</p>
        <button type="button" className="sp-outline" data-storepromo-auth="">Entrar</button>
      </div>
      <RememberedGoogleAccounts />
    </div>
  );
}

export function FavoriteProducts() {
  const catalog = useCatalog(true);
  const favorites = useFavorites("product");
  const stores = new Map(catalog.data?.stores.map((store) => [store.id, store]));
  const products = new Map(catalog.data?.products.map((product) => [product.id, product]));
  const clock = usePromotionClock(catalog.data?.products);
  const entries = (favorites.query.data ?? []).flatMap((id) => {
    const product = products.get(id);
    const store = product && stores.get(product.store_id);
    return product && store ? [catalogEntry(product, store, clock)] : [];
  });

  return (
    <MarketFrame inStoreSection>
      <main className="sp-container">
        <FavoriteCollectionsHeader collection="product" />
        <FavoriteFeedback favorites={favorites} />
        {favorites.sessionLoading || (favorites.viewerId && favorites.query.isPending) ? (
          <p className="sp-catalog-status" role="status">Carregando favoritos…</p>
        ) : !favorites.viewerId ? (
          <FavoritesSignIn collection="product" />
        ) : favorites.query.isError ? null : catalog.isPending ? (
          <p className="sp-catalog-status" role="status">Carregando catálogo…</p>
        ) : catalog.isError || catalog.usingLocalExamples ? (
          <CatalogError missingSchema={catalog.missingSchema} retry={() => void catalog.refetch()} />
        ) : entries.length ? (
          <ProductGrid entries={entries} showStore targetProduct="" favorites={favorites} />
        ) : (
          <div className="glass-post sp-form-panel rounded-3xl border">
            <p role="status">Você ainda não tem produtos favoritos.</p>
            <Link to="/" className="sp-shop-link">Explorar produtos <ArrowUpRight size={16} aria-hidden /></Link>
          </div>
        )}
      </main>
    </MarketFrame>
  );
}

export function StoreDirectory({ favoritesOnly = false }: { favoritesOnly?: boolean } = {}) {
  const [search, setSearch] = useState("");
  const catalog = useCatalog(favoritesOnly);
  const favorites = useFavorites("store");
  const term = searchKey(search);
  const available = catalog.data?.stores ?? [];
  const city = useMarketLocation();
  const filteringCity = !favoritesOnly && available.some((store) => marketCity(store) === city);
  const storesById = new Map(available.map((store) => [store.id, store]));
  const stores = favoritesOnly
    ? (favorites.query.data ?? []).flatMap((id) => {
        const store = storesById.get(id);
        return store ? [store] : [];
      })
    : available.filter((store) =>
        (!filteringCity || marketCity(store) === city) &&
        searchKey([store.name, storeRegion(store), store.postal_code, store.description].join(" ")).includes(term),
      );
  const favoriteLoading = favorites.sessionLoading || (favorites.viewerId && favorites.query.isPending);

  return (
    <MarketFrame inStoreSection>
      <main className="sp-container">
        {favoritesOnly ? (
          <FavoriteCollectionsHeader collection="store" />
        ) : (
          <div className="sp-page-heading">
            <div className="sp-store-heading">
              <h1>Lojas</h1>
              <Link to="/lojas-favoritas" className="sp-outline" data-storepromo-auth="">
                <Bookmark size={16} aria-hidden="true" /> Favoritas
              </Link>
            </div>
            {demo && <p className="sp-demo">Lojas demonstrativas</p>}
          </div>
        )}
        <LocalCatalogNotice catalog={catalog} />
        {!favoritesOnly && (
          <div className="sp-catalog-controls">
            <MarketLocation stores={available} />
            <SearchBox value={search} onChange={setSearch} label="Buscar lojas por nome, bairro ou cidade" />
          </div>
        )}
        <FavoriteFeedback favorites={favorites} />
        <div className="sp-feed sp-stores-grid">
          {favoritesOnly && favoriteLoading ? (
            <p className="sp-catalog-status" role="status">Carregando favoritos…</p>
          ) : favoritesOnly && !favorites.viewerId ? (
            <FavoritesSignIn collection="store" />
          ) : favoritesOnly && favorites.query.isError ? null : catalog.isPending ? (
            <p className="sp-catalog-status" role="status">Carregando lojas…</p>
          ) : catalog.isError || (favoritesOnly && catalog.usingLocalExamples) ? (
            <CatalogError missingSchema={catalog.missingSchema} retry={() => void catalog.refetch()} />
          ) : stores.length ? (
            stores.map((store) => (
              <article key={store.id} className="glass-post sp-card rounded-3xl border">
                <StoreAvatar store={store} />
                <div className="sp-card-content">
                  <h2><ShopLink store={store} /></h2>
                  <span className="sp-location">
                    <MapPin size={15} aria-hidden /> {storeRegion(store)}
                  </span>
                  <p>{store.description}</p>
                  <Availability store={store} />
                </div>
                {!catalog.usingLocalExamples && <FavoriteButton id={store.id} name={store.name} favorites={favorites} />}
              </article>
            ))
          ) : favoritesOnly ? (
            <div className="glass-post sp-form-panel rounded-3xl border">
              <p role="status">Você ainda não tem lojas favoritas.</p>
              <Link to="/lojas" className="sp-shop-link">Explorar lojas <ArrowUpRight size={16} aria-hidden /></Link>
            </div>
          ) : (
            <p role="status" className="sp-empty">
              {search ? "Nenhuma loja corresponde à busca." : "Nenhuma loja publicada por enquanto."}
            </p>
          )}
        </div>
      </main>
    </MarketFrame>
  );
}

type Favorites = ReturnType<typeof useFavorites>;

function StoreProfileHeading({ store }: { store: Store }) {
  const favorites = useFavorites("store");
  return (
    <>
      <div className="sp-store-heading">
        <h1>{store.name}</h1>
        <FavoriteButton id={store.id} name={store.name} favorites={favorites} />
      </div>
      <FavoriteFeedback favorites={favorites} />
    </>
  );
}

function FavoriteButton({
  id, name, favorites, product = false,
}: { id: string; name: string; favorites: Favorites; product?: boolean }) {
  const saved = favorites.query.data?.includes(id) ?? false;
  return (
    <button
      type="button"
      className={product ? "sp-outline sp-favorite sp-product-favorite" : "sp-outline sp-favorite"}
      aria-label={`Favoritar ${name}`}
      aria-pressed={saved}
      disabled={favorites.mutation.isPending || (favorites.viewerId !== null && !favorites.query.isSuccess)}
      data-storepromo-auth=""
      onClick={() => {
        if (favorites.viewerId) favorites.mutation.mutate({ id, saved: !saved });
      }}
    >
      <Bookmark size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

function FavoriteFeedback({ favorites }: { favorites: Favorites }) {
  if (favorites.query.isError) {
    return (
      <p className="sp-catalog-notice" role="alert">
        {isCatalogSchemaMissing(favorites.query.error)
          ? "Os favoritos ainda não estão disponíveis neste ambiente."
          : "Não foi possível carregar os favoritos."}{" "}
        <button type="button" className="sp-shop-link" onClick={() => void favorites.query.refetch()}>
          Tentar novamente
        </button>
      </p>
    );
  }
  if (favorites.mutation.isError) {
    return <p className="sp-catalog-notice" role="alert">Não foi possível atualizar os favoritos. Tente novamente.</p>;
  }
  return null;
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
  children,
  tabIndex,
}: { store: Store; className?: string; productId?: string; children?: ReactNode; tabIndex?: number }) {
  return (
    <Link
      className={className}
      tabIndex={tabIndex}
      to="/lojas/$slug"
      params={{ slug: store.slug }}
      hash={productId ? productAnchor(productId) : ""}
      hashScrollIntoView={false}
    >
      {children ?? <>{store.name} <ArrowUpRight size={15} aria-hidden /></>}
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
  favorites,
  compact = false,
}: {
  entries: CatalogEntry[];
  showStore: boolean;
  favorites: Favorites | undefined;
  checkoutStore?: string | null;
  targetProduct: string;
  compact?: boolean;
}) {
  const sales = useSoldCounts(entries.map(({ product }) => product.id));
  return (
    <div className={compact ? "sp-feed sp-product-grid sp-local-grid" : "sp-feed sp-product-grid"}>
      {entries.map(({ product, seller, offer, promotionBadge }) => (
        <ProductCard
          key={product.id}
          product={product}
          favorites={favorites}
          store={seller}
          offer={offer}
          promotionBadge={promotionBadge}
          showStore={showStore}
          selected={!showStore && productAnchor(product.id) === targetProduct}
          canCheckout={seller.id === checkoutStore && (seller.pickup || seller.delivery)}
          soldCount={sales.get(product.id)}
          compact={compact}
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
  soldCount,
  favorites,
  compact,
}: {
  product: Product;
  store: Store;
  showStore: boolean;
  offer: CatalogEntry["offer"];
  promotionBadge: CatalogEntry["promotionBadge"];
  selected: boolean;
  canCheckout: boolean;
  soldCount: number | undefined;
  favorites: Favorites | undefined;
  compact: boolean;
}) {
  const soldOut = !product.made_to_order && product.stock <= 0;
  const available = productAvailability(store, product);
  const canAdd = available.pickup || available.delivery;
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
      data-compact={compact ? "true" : undefined}
    >
      <div className={`sp-card-image${soldOut ? " sp-product-sold" : ""}`}>
        {product.image_url ? (
          <img src={product.image_url} alt="" loading="lazy" decoding="async" />
        ) : (
          <Package size={40} aria-hidden />
        )}
        {product.video_path && (
          <span className="sp-product-video-marker" title="Vídeo disponível">
            <Play size={13} aria-hidden="true" /><span className="sr-only">Vídeo disponível</span>
          </span>
        )}
        {compact && (
          <ShopLink store={store} productId={product.id} className="sp-local-photo-link" tabIndex={-1}>
            <span className="sr-only">Ver {product.name} na loja</span>
          </ShopLink>
        )}
        {!compact && favorites && (
          <div className="sp-card-tools">
            <MessageProductLink product={product} />
            {canAdd && <CartProductAction product={product} />}
            <FavoriteButton id={product.id} name={product.name} favorites={favorites} product />
          </div>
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
          <h3>
            {compact ? (
              <ShopLink store={store} productId={product.id} className="sp-local-product-name">
                {product.name}
              </ShopLink>
            ) : product.name}
          </h3>
          <div className="sp-product-price">
            <strong>{brl.format((offer?.price ?? product.price_cents) / 100)}</strong>
            {offer && (
              <s aria-label={`Preço normal ${brl.format(product.price_cents / 100)}`}>
                {brl.format(product.price_cents / 100)}
              </s>
            )}
          </div>
        </div>
        {compact ? (
          <>
            <SoldQuantity count={soldCount} />
            <Availability store={available} />
            <div className="sp-card-tools sp-local-product-tools">
              {favorites && (
                <>
                  {canAdd && <CartProductAction product={product} />}
                  <FavoriteButton id={product.id} name={product.name} favorites={favorites} product />
                </>
              )}
              <ProductMore product={product} store={store} canMessage={Boolean(favorites)} />
            </div>
          </>
        ) : (
          <>
            <SoldQuantity count={soldCount} />
            <ProductInformation product={product} store={store} />
          </>
        )}
        {showStore && !compact && (
          <footer className="sp-product-footer">
            <span className="sp-location">
              <MapPin size={13} aria-hidden /> {storeRegion(store)}
            </span>
            <ShopLink store={store} productId={product.id} className="sp-product-action sp-product-ad-link" />
          </footer>
        )}
        {!compact && product.video_path && <ProductVideo path={product.video_path} />}
        {!showStore && !soldOut && !product.made_to_order && (
          <ProductCheckout product={product} shop={store} enabled={canCheckout} />
        )}
      </div>
    </article>
  );
}

function ProductInformation({ product, store, expanded = false }: {
  product: Product;
  store: Store;
  expanded?: boolean;
}) {
  const variants = product.variants ?? [];
  const options = variants.length > 0 && (
    <ul className="sp-product-variants">
      {variants.map((variant) => (
        <li key={variant.id}>
          {variant.name}
          {!product.made_to_order && (variant.stock > 0 ? " · Disponível" : " · Esgotada")}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <p className="sp-product-description">{product.description}</p>
      {product.made_to_order && <p className="font-semibold">Feito sob pedido</p>}
      {expanded ? options : options && (
        <details className="relative z-[3] w-fit max-w-full">
          <summary className="sp-shop-link cursor-pointer">Ver opções</summary>
          {options}
        </details>
      )}
      <Availability store={productAvailability(store, product)} />
    </>
  );
}

function ProductMore({ product, store, canMessage }: { product: Product; store: Store; canMessage: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="sp-outline sp-card-tool" aria-label={"Mais informações sobre " + product.name}>
          <Ellipsis size={19} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} className="sp-product-more"
        aria-label={"Informações de " + product.name}>
        <strong>{product.name}</strong>
        <ProductInformation product={product} store={store} expanded />
        {product.video_path && <ProductVideo path={product.video_path} />}
        <span className="sp-location"><MapPin size={14} aria-hidden /> {storeRegion(store)}</span>
        <ShopLink store={store} productId={product.id} />
        {canMessage && <MessageProductLink product={product} showLabel />}
      </PopoverContent>
    </Popover>
  );
}

const soldFormat = new Intl.NumberFormat("pt-BR");

function SoldQuantity({ count }: { count: number | undefined }) {
  return count === undefined ? null : (
    <small className="sp-sold-quantity">{soldFormat.format(count)} {count === 1 ? "vendido" : "vendidos"}</small>
  );
}

function Availability({ store }: { store: Pick<Store, "pickup" | "delivery"> }) {
  if (!store.pickup && !store.delivery) return null;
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
