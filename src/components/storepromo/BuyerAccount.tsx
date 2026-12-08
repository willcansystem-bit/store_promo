import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { Link, Navigate } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { isMissingAdminSchema, useStoreAdminRole } from "@/lib/storepromo-admin";
import { demo } from "@/lib/storepromo";
import { GoogleAccess, SignOutButton, useMarketSession } from "./AccountAccess";
import { MarketFrame } from "./MarketFrame";
import { LoyaltyWallet } from "./LoyaltyWallet";
import { demoBuyerId } from "@/lib/storepromo-buyer";
import { BuyerProfile } from "./BuyerProfile";
import { BuyerCheckoutOrders, DemoCheckoutOrders } from "./Checkout";

export function BuyerAccount() {
  return demo ? (
    <AccountPage>
      <p className="sp-demo">Conta demonstrativa. Use dados fictícios para testar uma compra.</p>
      <BuyerProfile buyerId={demoBuyerId} />
      <DemoCheckoutOrders />
    </AccountPage>
  ) : (
    <BuyerSession />
  );
}

function AccountPage({ children }: { children: ReactNode }) {
  return (
    <MarketFrame>
      <main className="sp-container sp-seller">
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>Minha conta</h1>
          {children}
        </section>
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h2>Tem uma loja?</h2>
          <Link to="/vender" className="sp-shop-link">
            Abrir área do lojista <ArrowUpRight size={16} aria-hidden />
          </Link>
        </section>
      </main>
    </MarketFrame>
  );
}

function BuyerSession() {
  const session = useMarketSession();
  if (session.status === "loading") {
    return (
      <AccountPage>
        <p role="status">Carregando conta…</p>
      </AccountPage>
    );
  }
  if (session.status !== "ready") {
    return (
      <AccountPage>
        <p role="alert">Não foi possível carregar a conta.</p>
      </AccountPage>
    );
  }
  if (session.user) {
    return <AccountDestination key={session.user.id} user={session.user} />;
  }
  return (
    <AccountPage>
      <GoogleAccess
        path="/conta"
        loginFailed={session.loginFailed}
        description="Use sua conta Google para acessar sua conta de comprador."
      />
    </AccountPage>
  );
}

function AccountDestination({ user }: { user: User }) {
  const access = useStoreAdminRole(user.id);
  const setupEmail = import.meta.env["VITE_STOREPROMO_ADMIN_SETUP_EMAIL"]?.trim().toLowerCase();
  const isSetupAccount =
    setupEmail && user.email_confirmed_at && user.email?.toLowerCase() === setupEmail;

  if (access.isPending) {
    return (
      <AccountPage>
        <p role="status">Verificando o acesso da sua conta…</p>
      </AccountPage>
    );
  }

  const setupPending =
    isMissingAdminSchema(access.error) || (access.isSuccess && access.data === null);
  // The designated account can see the setup status. AdminPanel checks the live role.
  if ((access.isSuccess && access.data) || (isSetupAccount && setupPending)) {
    return <Navigate to="/admin" replace />;
  }

  return (
    <AccountPage>
      <p>{user.email}</p>
      <BuyerProfile buyerId={user.id} />
      <BuyerCheckoutOrders buyerId={user.id} />
      <LoyaltyWallet buyerId={user.id} />
      <SignOutButton />
    </AccountPage>
  );
}
