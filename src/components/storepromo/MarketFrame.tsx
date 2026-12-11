import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Home, MessageCircle, Settings, Shield, ShoppingCart, Store, Tag, UserRound } from "lucide-react";
import { useStoreCart } from "@/lib/storepromo-cart";

const buyerHome = { to: "/", label: "Vitrine", icon: Home } as const;

const navigation = {
  buyer: [
    { to: "/promo", label: "Promo", icon: Tag },
    { ...buyerHome, label: "Lojas Locais" },
    { to: "/conta", label: "Conta", icon: UserRound },
  ],
  seller: [{ to: "/vender", label: "Minha loja", icon: Store }, buyerHome],
  admin: [{ to: "/admin", label: "Administração", icon: Shield }, buyerHome],
} as const;

type Area = keyof typeof navigation;

export function toggleTheme() {
  const page = document.documentElement;
  const theme = page.dataset["storepromoTheme"] === "dark" ? "light" : "dark";
  page.dataset["storepromoTheme"] = theme;
  try {
    localStorage.setItem("storepromo:theme", theme);
  } catch {
    // The active page can still change theme when browser storage is unavailable.
  }
}

export function MarketFrame({
  children,
  area = "buyer",
  immersive = false,
  inStoreSection = false,
}: { children: ReactNode; area?: Area; immersive?: boolean; inStoreSection?: boolean }) {
  const cartCount = useStoreCart().lines.reduce((count, line) => count + line.quantity, 0);
  return (
    <div className={immersive ? "sp-market sp-market-immersive" : "sp-market"}>
      <div className="sp-surface">
        <header className={immersive ? "sp-header sp-immersive-header" : "sp-header"}>
          <div className="sp-header-content">
            <Link to="/" aria-label="StorePromo — início" className="sp-brand">
              <Store className="sp-brand-icon" aria-hidden="true" />
              <span>
                Store<span className="sp-brand-accent">Promo</span>
              </span>
            </Link>
            {area !== "buyer" && (
              <span className="sp-area">{area === "admin" ? "Administração" : "Lojista"}</span>
            )}
            <div className="sp-header-tools">
              <Link to="/ajustes" search={area === "buyer" ? {} : { painel: area }}
                className="sp-icon-button" aria-label="Configurações" data-storepromo-auth="">
                <Settings size={19} aria-hidden="true" />
              </Link>
              <Link to="/carrinho" className="sp-icon-button" data-storepromo-auth=""
                aria-label={cartCount ? "Carrinho de compras, " + cartCount + " unidades" : "Carrinho de compras"}>
                <ShoppingCart size={19} aria-hidden="true" />
                {cartCount > 0 && <span className="sp-cart-badge" aria-hidden="true">{cartCount > 99 ? "99+" : cartCount}</span>}
              </Link>
              <Link to="/mensagens" className="sp-icon-button" aria-label="Mensagens" data-storepromo-auth="">
                <MessageCircle size={19} aria-hidden="true" />
              </Link>

            </div>
          </div>
        </header>
        {children}
        {area !== "buyer" && (
          <footer className="sp-container py-4">
            <Link to="/privacidade" className="sp-shop-link">Privacidade</Link>
          </footer>
        )}
      </div>
      <nav aria-label="Navegação inferior" className="sp-dock" data-area={area}>
        {navigation[area].map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true, includeSearch: false }}
            aria-current={to === "/" && inStoreSection ? "true" : undefined}
            className="sp-dock-link"
            data-storepromo-auth={to === "/conta" ? "" : undefined}
          >
            <Icon size={18} strokeWidth={1.65} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
