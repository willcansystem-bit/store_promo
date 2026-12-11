import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Minus, Package, Plus, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cartLineKey, useMarketViewer, useStoreCart, type CartLine } from "@/lib/storepromo-cart";
import { useCheckoutStore } from "@/lib/storepromo-checkout";
import { getProductOffer } from "@/lib/storepromo-offers";
import { brl, productAvailability, type Product, type Store } from "@/lib/storepromo";
import { CartCheckout } from "./CartCheckout";
import { MarketToolPage } from "./MarketTools";
import { useCatalog } from "./useCatalog";

type CartItem = {
  line: CartLine;
  product: Product;
  store: Store;
  max: number;
  price: number;
};

function stockFor(product: Product, variantId: string | null) {
  if (product.made_to_order) return 0;
  const variants = product.variants ?? [];
  const stock = variants.length
    ? (variants.find((variant) => variant.id === variantId)?.stock ?? 0)
    : variantId === null
      ? product.stock
      : 0;
  return Math.min(stock, 20);
}

function isSelectable({ line, max, store, product }: CartItem) {
  const available = productAvailability(store, product);
  return line.quantity <= max && (available.pickup || available.delivery);
}

function selectionState(rows: CartItem[], selected: Set<string>) {
  const picked = rows.filter(({ line }) => selected.has(cartLineKey(line))).length;
  return picked === 0 ? false : picked === rows.length ? true : "indeterminate";
}

export function ShoppingCartPage() {
  const viewer = useMarketViewer();
  return viewer ? (
    <CartContents key={viewer} />
  ) : (
    <MarketToolPage title="Carrinho" children={null} />
  );
}

function CartContents() {
  const cart = useStoreCart();
  const catalog = useCatalog(true);
  const checkoutStore = useCheckoutStore(cart.lines.length > 0);
  const [selected, setSelected] = useState(new Set<string>());
  const [editing, setEditing] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [notice, setNotice] = useState("");
  const products = new Map(catalog.data?.products.map((product) => [product.id, product]));
  const stores = new Map(catalog.data?.stores.map((store) => [store.id, store]));
  const groups = new Map<string, { store: Store; rows: CartItem[] }>();
  const missing: CartLine[] = [];

  for (const line of cart.lines) {
    const product = products.get(line.productId);
    const store = product && stores.get(product.store_id);
    if (!product || !store) {
      missing.push(line);
      continue;
    }
    const row = {
      line,
      product,
      store,
      max: stockFor(product, line.variantId),
      price: getProductOffer(product)?.price ?? product.price_cents,
    };
    const group = groups.get(store.id);
    if (group) group.rows.push(row);
    else groups.set(store.id, { store, rows: [row] });
  }

  const rows = [...groups.values()].flatMap((group) => group.rows);
  const selectable = rows.filter(isSelectable);
  const chosen = selectable.filter(({ line }) => selected.has(cartLineKey(line)));
  const total = chosen.reduce((sum, row) => sum + row.price * row.line.quantity, 0);
  const units = chosen.reduce((sum, row) => sum + row.line.quantity, 0);
  const cartUnits = cart.lines.reduce((sum, line) => sum + line.quantity, 0);
  const cartPage = (children: ReactNode) => (
    <MarketToolPage
      title={cartUnits ? "Carrinho (" + cartUnits + ")" : "Carrinho"}
      className="sp-shopping-cart"
    >
      {children}
    </MarketToolPage>
  );

  function select(items: CartItem[], checked: boolean) {
    setReview(false);
    setSelected((previous) => {
      const next = new Set(previous);
      for (const item of items) {
        const key = cartLineKey(item.line);
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  function editLine(item: CartItem, variantId: string | null, quantity: number) {
    const nextLine = { ...item.line, variantId, quantity };
    if (!cart.change(item.line, nextLine, stockFor(item.product, variantId))) {
      setNotice("A quantidade ultrapassa o estoque ou o limite disponível para esta opção.");
      return;
    }
    setNotice("");
    const oldKey = cartLineKey(item.line);
    const newKey = cartLineKey(nextLine);
    if (oldKey !== newKey && selected.has(oldKey)) {
      setSelected((previous) => {
        const next = new Set(previous);
        next.delete(oldKey);
        next.add(newKey);
        return next;
      });
    }
  }

  function remove(lines: CartLine[]) {
    cart.removeMany(lines);
    const keys = new Set(lines.map(cartLineKey));
    setSelected((previous) => new Set([...previous].filter((key) => !keys.has(key))));
    setNotice("");
  }

  if (orderPlaced) {
    return (
      <MarketToolPage title="Pedido de teste registrado" className="sp-shopping-cart">
        <p role="status">Nenhuma cobrança foi realizada.</p>
        <Link to="/conta" className="sp-shop-link">
          Meus pedidos de teste
        </Link>
        <button
          type="button"
          className="sp-cart-text-action w-fit"
          onClick={() => setOrderPlaced(false)}
        >
          Voltar ao carrinho
        </button>
      </MarketToolPage>
    );
  }
  if (!cart.ready) return cartPage(<p role="status">Carregando carrinho…</p>);

  if (!cart.lines.length) {
    return cartPage(
      <>
        <p>Seu carrinho está vazio.</p>
        <Link to="/" className="sp-shop-link">
          Ver produtos
        </Link>
      </>,
    );
  }
  if (catalog.isPending) return cartPage(<p role="status">Carregando itens…</p>);
  if (catalog.isError)
    return cartPage(<p role="alert">Não foi possível consultar os produtos do carrinho.</p>);

  if (review && chosen.length) {
    return (
      <CartCheckout
        rows={chosen}
        checkoutStore={catalog.usingLocalExamples ? undefined : checkoutStore}
        onBack={() => setReview(false)}
        onDemoSaved={(lines) => {
          remove(lines);
          setReview(false);
          setOrderPlaced(true);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return cartPage(
    <>
      <div className="sp-cart-page-tools">
        <Link to="/" className="sp-cart-text-action">
          <ArrowLeft size={16} aria-hidden="true" /> Vitrine
        </Link>
        <button
          type="button"
          className="sp-cart-text-action"
          onClick={() => setEditing(editing === "all" ? null : "all")}
        >
          {editing === "all" ? "Concluir edição" : "Editar carrinho"}
        </button>
      </div>
      {notice && (
        <p role="status" className="sp-cart-note">
          {notice}
        </p>
      )}
      {[...groups.values()].map(({ store, rows: groupRows }) => {
        const available = groupRows.filter(isSelectable);
        const isEditing = editing === "all" || editing === store.id;
        return (
          <section key={store.id} className="sp-cart-store" aria-label={"Itens de " + store.name}>
            <div className="sp-cart-store-heading">
              <CartCheck
                label={"Selecionar todos os itens de " + store.name}
                checked={selectionState(available, selected)}
                disabled={!available.length}
                onChange={(checked) => select(available, checked)}
              />
              <Link to="/lojas/$slug" params={{ slug: store.slug }} className="sp-cart-store-link">
                {store.name}
                <ChevronRight size={15} aria-hidden="true" />
              </Link>
              {editing !== "all" && (
                <button
                  type="button"
                  className="sp-cart-text-action"
                  aria-label={(isEditing ? "Concluir edição de " : "Editar itens de ") + store.name}
                  onClick={() => setEditing(isEditing ? null : store.id)}
                >
                  {isEditing ? "Concluir" : "Editar"}
                </button>
              )}
            </div>
            <ul className="sp-cart-store-items">
              {groupRows.map((item) => (
                <CartProductRow
                  key={cartLineKey(item.line)}
                  item={item}
                  isEditing={isEditing}
                  checked={selected.has(cartLineKey(item.line)) && isSelectable(item)}
                  onSelect={(checked) => select([item], checked)}
                  onEdit={(variant, quantity) => editLine(item, variant, quantity)}
                  onRemove={() => remove([item.line])}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {missing.length > 0 && (
        <section className="sp-cart-store sp-cart-missing" aria-label="Produtos indisponíveis">
          <div className="sp-cart-store-heading">
            <strong>Produtos indisponíveis ({missing.length})</strong>
            <button type="button" className="sp-cart-text-action" onClick={() => remove(missing)}>
              Limpar
            </button>
          </div>
        </section>
      )}
      <footer className="sp-cart-summary" aria-label="Resumo do carrinho">
        <div className="sp-cart-select-all">
          <CartCheck
            label="Selecionar tudo"
            checked={selectionState(selectable, selected)}
            disabled={!selectable.length}
            onChange={(checked) => select(selectable, checked)}
          >
            Tudo
          </CartCheck>
        </div>
        <div className="sp-cart-summary-price">
          <small>Subtotal</small>
          <strong aria-live="polite">{brl.format(total / 100)}</strong>
        </div>
        <button
          type="button"
          className="sp-button sp-purchase-action"
          disabled={!chosen.length}
          onClick={() => {
            setReview(true);
            window.scrollTo(0, 0);
          }}
        >
          Continuar ({units})
        </button>
      </footer>
    </>,
  );
}

function CartCheck({
  label,
  checked,
  disabled,
  onChange,
  children,
}: {
  label: string;
  checked: boolean | "indeterminate";
  disabled: boolean;
  onChange: (checked: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <label className="sp-cart-check">
      <Checkbox
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
      />
      {children}
    </label>
  );
}

function CartProductRow({
  item,
  checked,
  isEditing,
  onSelect,
  onEdit,
  onRemove,
}: {
  item: CartItem;
  checked: boolean;
  isEditing: boolean;
  onSelect: (checked: boolean) => void;
  onEdit: (variantId: string | null, quantity: number) => void;
  onRemove: () => void;
}) {
  const { line, product, store, max, price } = item;
  const variants = product.variants ?? [];
  const variantName = variants.find(({ id }) => id === line.variantId)?.name;
  return (
    <li className="sp-cart-product-row">
      <CartCheck
        label={"Selecionar " + product.name + (variantName ? " · " + variantName : "")}
        checked={checked}
        disabled={!isSelectable(item)}
        onChange={onSelect}
      />
      <Link
        to="/lojas/$slug"
        params={{ slug: store.slug }}
        hash={"produto-" + product.id}
        aria-label={"Ver " + product.name}
        className="sp-cart-picture"
      >
        {product.image_url ? (
          <img src={product.image_url} alt="" loading="lazy" decoding="async" />
        ) : (
          <Package size={22} aria-hidden="true" />
        )}
      </Link>
      <div className="sp-cart-product-body">
        <strong>{product.name}</strong>
        {variants.length > 0 && (
          <select
            className="sp-cart-variant"
            aria-label={"Opção de " + product.name}
            value={variantName ? (line.variantId ?? "") : ""}
            onChange={(event) => {
              const id = event.currentTarget.value;
              onEdit(id, line.quantity);
            }}
          >
            {!variantName && (
              <option value="" disabled>
                Escolha outra opção
              </option>
            )}
            {variants.map((variant) => (
              <option key={variant.id} value={variant.id} disabled={!stockFor(product, variant.id)}>
                {variant.name}
              </option>
            ))}
          </select>
        )}
        <div className="sp-cart-line-bottom">
          <strong className="sp-cart-line-price">
            {brl.format((price * line.quantity) / 100)}
          </strong>
          <div
            className="sp-cart-stepper"
            role="group"
            aria-label={"Quantidade de " + product.name}
          >
            <button
              type="button"
              aria-label={"Diminuir quantidade de " + product.name}
              disabled={!max || line.quantity <= 1}
              onClick={() => onEdit(line.variantId, Math.min(line.quantity - 1, max))}
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <span aria-label="Quantidade atual">{line.quantity}</span>
            <button
              type="button"
              aria-label={"Aumentar quantidade de " + product.name}
              disabled={line.quantity >= max}
              onClick={() => onEdit(line.variantId, line.quantity + 1)}
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        {!max && <small className="sp-cart-note">Opção indisponível</small>}
        {max > 0 && line.quantity > max && (
          <small className="sp-cart-note">Estoque atualizado. Reduza a quantidade.</small>
        )}
        {(isEditing || !max) && (
          <button
            type="button"
            className="sp-cart-text-action"
            aria-label={"Remover " + product.name}
            onClick={onRemove}
          >
            <Trash2 size={15} aria-hidden="true" /> Remover
          </button>
        )}
      </div>
    </li>
  );
}
