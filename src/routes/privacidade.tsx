import { createFileRoute, Link } from "@tanstack/react-router";
import { MarketFrame } from "@/components/storepromo/MarketFrame";

export const Route = createFileRoute("/privacidade")({
  head: () => ({ meta: [{ title: "Privacidade | StorePromo" }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const privacyEmail = import.meta.env["VITE_STOREPROMO_PRIVACY_EMAIL"]?.trim();

  return (
    <MarketFrame>
      <main className="sp-container sp-seller">
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>Privacidade no StorePromo</h1>
          <p>Você pode ver a vitrine e as lojas como visitante. Ao entrar com Google, usamos os dados da conta para identificar você e guardar suas interações, como favoritos e curtidas.</p>
          <h2>Cadastro e pedidos</h2>
          <p>Nome e endereço são usados para o cadastro do comprador e a compra. Se você usar o preenchimento por CEP, enviamos o CEP digitado ao ViaCEP para consultar o endereço. O StorePromo guarda informações dos pedidos e do estado do pagamento.</p>
          <h2>Dados de lojas</h2>
          <p>O perfil da loja, catálogo, horários e informações comerciais que a loja escolhe publicar podem aparecer na vitrine.</p>
          <h2>Serviços usados</h2>
          <p>O Supabase armazena dados do aplicativo. O Google autentica a conta. Em compras com pagamento online, o Mercado Pago processa o pagamento na própria tela.</p>
          <h2>Contas lembradas</h2>
          <p>Se você escolher lembrar a conta Google, o nome e o e-mail ficam no navegador. Você pode removê-los em Favoritos ou desmarcar a opção em Minha conta.</p>
          <h2>Solicitações sobre sua conta</h2>
          <Link to="/excluir-conta" className="sp-shop-link">Solicitar exclusão da conta</Link>
          {privacyEmail && <p>Fale com a equipe de privacidade em <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a></p>}
        </section>
      </main>
    </MarketFrame>
  );
}
