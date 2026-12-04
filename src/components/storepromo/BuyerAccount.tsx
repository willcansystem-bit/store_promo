import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { demo } from "@/lib/storepromo";
import { EmailAccess, SignOutButton, useMarketSession } from "./AccountAccess";
import { MarketFrame } from "./MarketFrame";

export function BuyerAccount() {
  return (
    <MarketFrame>
      <main className="sp-container sp-seller">
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>Minha conta</h1>
          {demo ? (
            <p>
              O acesso à conta será habilitado no ambiente de homologação. Você já pode explorar a
              vitrine demonstrativa.
            </p>
          ) : (
            <BuyerSession />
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

function BuyerSession() {
  const session = useMarketSession();
  if (session.status === "loading") return <p role="status">Carregando conta…</p>;
  if (session.status !== "ready") return <p role="alert">Não foi possível carregar a conta.</p>;
  return session.user ? (
    <>
      <p>{session.user.email}</p>
      <SignOutButton />
    </>
  ) : (
    <EmailAccess
      path="/conta"
      description="Entre com seu e-mail para acessar sua conta de comprador."
    />
  );
}
