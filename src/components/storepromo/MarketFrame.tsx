import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Home, Moon, Shield, Sparkles, Store, Sun, UserRound } from "lucide-react";

const buyerHome = { to: "/", label: "Vitrine", icon: Home } as const;

const navigation = {
  buyer: [
    { ...buyerHome, label: "Início" },
    { to: "/for-you", label: "For You", icon: Sparkles },
    { to: "/lojas", label: "Lojas", icon: Store },
    { to: "/conta", label: "Conta", icon: UserRound },
  ],
  seller: [{ to: "/vender", label: "Minha loja", icon: Store }, buyerHome],
  admin: [{ to: "/admin", label: "Administração", icon: Shield }, buyerHome],
} as const;

type Area = keyof typeof navigation;

function toggleTheme() {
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
}: { children: ReactNode; area?: Area; immersive?: boolean }) {
  return (
    <div className={immersive ? "sp-market sp-market-immersive" : "sp-market"}>
      <div className="sp-surface">
        {!immersive && <header className="sp-header">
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
            <button
              type="button"
              aria-label="Alternar tema"
              onClick={toggleTheme}
              className="sp-theme"
            >
              <Moon className="sp-theme-moon" size={18} aria-hidden="true" />
              <Sun className="sp-theme-sun" size={18} aria-hidden="true" />
            </button>
          </div>
        </header>}
        {children}
      </div>
      <nav aria-label="Navegação inferior" className="sp-dock" data-area={area}>
        {navigation[area].map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to !== "/lojas", includeSearch: false }}
            className="sp-dock-link"
          >
            <Icon size={18} strokeWidth={1.65} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
