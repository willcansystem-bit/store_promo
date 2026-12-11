import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { demo } from "@/lib/storepromo";
import { useMarketViewer } from "@/lib/storepromo-cart";
import { useStoreAdminRole } from "@/lib/storepromo-admin";

import { MarketFrame, toggleTheme } from "./MarketFrame";

import { setDemoSignedOut, SignOutButton } from "./AccountAccess";

export type MarketArea = "buyer" | "seller" | "admin";

export function MarketToolPage({
  title,
  children,
  area = "buyer",
  className,
}: {
  title: string;
  children: React.ReactNode;
  area?: MarketArea;
  className?: string;
}) {
  const viewer = useMarketViewer();
  return (
    <MarketFrame area={area}>
      <main
        className={className ? "sp-container sp-seller " + className : "sp-container sp-seller"}
      >
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>{title}</h1>
          {viewer ? (
            children
          ) : (
            <button type="button" className="sp-button w-fit" data-storepromo-auth="">
              Entrar
            </button>
          )}
        </section>
      </main>
    </MarketFrame>
  );
}

export function StoreSettings({ area }: { area: MarketArea }) {
  const viewer = useMarketViewer();
  return (
    <MarketToolPage title="Configurações" area={area}>
      {viewer && <SettingsLinks area={area} viewer={viewer} />}
    </MarketToolPage>
  );
}

function SettingsLinks({ area, viewer }: { area: MarketArea; viewer: string }) {
  const navigate = useNavigate();
  const admin = useStoreAdminRole(demo ? "" : viewer);
  const [showTheme, setShowTheme] = useState(false);

  return (
    <div className="sp-settings-list">
      <Link to="/conta" className="sp-shop-link">
        Minha conta e endereços
      </Link>
      <Link to="/vender" className="sp-shop-link">
        {area === "seller" ? "Perfil e preferências da loja" : "Área do lojista"}
      </Link>
      {(admin.data || (demo && area === "admin")) && (
        <Link to="/admin" className="sp-shop-link">
          Configurações administrativas
        </Link>
      )}
      <Link to="/privacidade" className="sp-shop-link">
        Privacidade
      </Link>
      <button
        type="button"
        className="sp-outline w-fit"
        onClick={() => {
          toggleTheme();
          setShowTheme(true);
        }}
      >
        <Moon className="sp-theme-moon" size={16} aria-hidden="true" />
        <Sun className="sp-theme-sun" size={16} aria-hidden="true" />
        Alternar tema
      </button>
      {showTheme && <p role="status">Tema atualizado.</p>}
      {demo ? (
        <button
          type="button"
          className="sp-outline w-fit"
          onClick={() => {
            setDemoSignedOut(true);
            void navigate({ to: "/", replace: true });
          }}
        >
          Sair
        </button>
      ) : (
        <SignOutButton />
      )}
    </div>
  );
}
