import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Home, Moon, Shield, Store, Sun, UserRound } from "lucide-react";

const buyerHome = { to: "/", label: "Vitrine", icon: Home } as const;

const navigation = {
  buyer: [
    { ...buyerHome, label: "Início" },
    { to: "/lojas", label: "Lojas", icon: Store },
    { to: "/conta", label: "Conta", icon: UserRound },
  ],
  seller: [{ to: "/vender", label: "Minha loja", icon: Store }, buyerHome],
  admin: [{ to: "/admin", label: "Administração", icon: Shield }, buyerHome],
} as const;

type Area = keyof typeof navigation;

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem("giro:theme", dark ? "dark" : "light");
  } catch {
    // The active page can still change theme when browser storage is unavailable.
  }
}

export function MarketFrame({ children, area = "buyer" }: { children: ReactNode; area?: Area }) {
  return (
    <div className="sp-market mx-auto flex min-h-screen justify-center bg-app-surround">
      <div className="giro-surface min-h-screen w-full max-w-[640px] border-x border-border bg-background pb-24 shadow-xl">
        <header className="glass sticky top-0 z-30 border-b">
          <div className="flex h-14 items-center justify-between gap-3 px-4">
            <Link
              to="/"
              aria-label="StorePromo — início"
              className="inline-flex text-2xl font-black tracking-tight"
            >
              Store<span className="text-primary">Promo</span>
            </Link>
            {area !== "buyer" && (
              <span className="ml-auto text-xs font-semibold text-muted-foreground">
                {area === "admin" ? "Administração" : "Lojista"}
              </span>
            )}
            <button
              type="button"
              aria-label="Alternar tema"
              onClick={toggleTheme}
              className="rounded-full border border-border bg-card/45 p-2.5 hover:border-primary/35"
            >
              <Moon className="size-5 dark:hidden" aria-hidden="true" />
              <Sun className="hidden size-5 dark:block" aria-hidden="true" />
            </button>
          </div>
        </header>
        {children}
      </div>
      <nav
        aria-label="Navegação inferior"
        className={`glass glass-dock fixed bottom-2 left-1/2 z-40 grid w-[calc(100%_-_1rem)] max-w-[624px] -translate-x-1/2 gap-1 rounded-full border p-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] ${area === "buyer" ? "grid-cols-3" : "grid-cols-2"}`}
      >
        {navigation[area].map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to !== "/lojas", includeSearch: false }}
            className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full border border-transparent px-1 text-xs text-muted-foreground hover:bg-card/50 hover:text-foreground data-[status=active]:border-primary/30 data-[status=active]:bg-primary/12 data-[status=active]:text-foreground"
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
