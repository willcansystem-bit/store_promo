import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { isMissingAdminSchema, useStoreAdminRole } from "@/lib/storepromo-admin";
import { demo } from "@/lib/storepromo";
import { GoogleAccess, setDemoSignedOut, SignOutButton, useMarketSession } from "./AccountAccess";
import { MarketFrame } from "./MarketFrame";
import { EmailAccess, RecoverPassword } from "./EmailAccess";
import { LoyaltyWallet } from "./LoyaltyWallet";
import { demoBuyerId } from "@/lib/storepromo-buyer";
import { BuyerProfile } from "./BuyerProfile";
import { RememberGoogleAccount } from "./RememberedGoogleAccounts";
import { BuyerCheckoutOrders, DemoCheckoutOrders } from "./Checkout";

type AddressRegistration = { startAddressRegistration: boolean };

export function BuyerAccount({
  startAddressRegistration = false,
  recoverPassword = false,
}: Partial<AddressRegistration> & { recoverPassword?: boolean }) {
  if (!demo && recoverPassword) {
    return (
      <AccountPage>
        <RecoverPassword />
      </AccountPage>
    );
  }
  return demo ? (
    <DemoBuyerAccount startAddressRegistration={startAddressRegistration} />
  ) : (
    <BuyerSession startAddressRegistration={startAddressRegistration} />
  );
}

function DemoBuyerAccount({ startAddressRegistration }: AddressRegistration) {
  const navigate = useNavigate();

  function signOut() {
    setDemoSignedOut(true);
    void navigate({ to: "/", replace: true });
  }

  return (
    <AccountPage
      action={
        <button type="button" className="sp-outline" onClick={signOut}>
          Sair
        </button>
      }
    >
      <p className="sp-demo">Conta demonstrativa. Use dados fictícios para testar uma compra.</p>
      <BuyerProfile buyerId={demoBuyerId} startAddressRegistration={startAddressRegistration} />
      <DemoCheckoutOrders />
    </AccountPage>
  );
}

function AccountPage({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <MarketFrame>
      <main className="sp-container sp-seller">
        <section className="glass-post sp-form-panel rounded-3xl border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1>Minha conta</h1>
            {action}
          </div>
          {children}
          <div className="flex flex-wrap gap-3">
            <Link to="/privacidade" className="sp-shop-link">Privacidade</Link>
            {!demo && action && <Link to="/excluir-conta" className="sp-shop-link">Solicitar exclusão da conta</Link>}
          </div>
          {action && (
            <Link to="/produtos-favoritos" className="sp-shop-link">
              Favoritos
            </Link>
          )}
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

function BuyerSession({ startAddressRegistration }: AddressRegistration) {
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
    return (
      <AccountDestination
        key={session.user.id}
        user={session.user}
        startAddressRegistration={startAddressRegistration}
      />
    );
  }
  return (
    <AccountPage>
      <GoogleAccess
        path="/conta"
        loginFailed={session.loginFailed}
        emailCallback={session.emailCallback ?? false}
        description="Entre para acessar sua conta de comprador."
      />
      <EmailAccess />
    </AccountPage>
  );
}

function AccountDestination({
  user,
  startAddressRegistration,
}: { user: User } & AddressRegistration) {
  const access = useStoreAdminRole(user.id);
  const setupEmail = import.meta.env["VITE_STOREPROMO_ADMIN_SETUP_EMAIL"]?.trim().toLowerCase();
  const isSetupAccount =
    setupEmail && user.email_confirmed_at && user.email?.toLowerCase() === setupEmail;

  const setupPending =
    isMissingAdminSchema(access.error) || (access.isSuccess && access.data === null);
  // The designated account can see the setup status. AdminPanel checks the live role.
  if ((access.isSuccess && access.data) || (isSetupAccount && setupPending)) {
    return <Navigate to="/admin" replace />;
  }

  return (
    <AccountPage action={<SignOutButton />}>
      <p>{user.email}</p>
      <RememberGoogleAccount user={user} />
      <BuyerProfile buyerId={user.id} startAddressRegistration={startAddressRegistration} />
      <BuyerCheckoutOrders buyerId={user.id} />
      <LoyaltyWallet buyerId={user.id} />
    </AccountPage>
  );
}
