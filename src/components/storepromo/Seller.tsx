import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { ProductManager } from "./ProductManager";
import { MarketFrame } from "./MarketFrame";
import { demo, searchKey, storepromoClient } from "@/lib/storepromo";
import { EmailAccess, SignOutButton, useMarketSession } from "./AccountAccess";

const statusLabels = {
  pending: "Aguardando aprovação",
  approved: "Loja aprovada",
  suspended: "Loja suspensa",
};

export function Seller() {
  return (
    <MarketFrame area="seller">
      <main className="sp-container sp-seller">
        <Link to="/" className="sp-back">
          <ArrowLeft size={16} aria-hidden /> Voltar à vitrine
        </Link>
        <section className="glass-post sp-form-panel rounded-3xl border">
          <h1>Área do lojista</h1>
          {demo ? (
            <p>
              O cadastro de lojas será habilitado no ambiente de homologação. Você pode explorar a
              vitrine demonstrativa enquanto isso.
            </p>
          ) : (
            <SellerAccount />
          )}
        </section>
      </main>
    </MarketFrame>
  );
}

function SellerAccount() {
  const session = useMarketSession();
  if (session.status === "loading") return <p role="status">Carregando conta…</p>;
  if (session.status !== "ready") return <p role="alert">Não foi possível carregar a conta.</p>;
  return session.user ? (
    <SellerProfile key={session.user.id} userId={session.user.id} />
  ) : (
    <EmailAccess
      path="/vender"
      description="Entre com seu e-mail para cadastrar ou atualizar sua loja."
    />
  );
}

function SellerProfile({ userId }: { userId: string }) {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const profileKey = ["storepromo", "seller-profile", userId];
  const profile = useQuery({
    queryKey: profileKey,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_my_store").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const store = profile.data;

  async function saveStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profile.isPending || profile.isError) return;
    const form = new FormData(event.currentTarget);
    const details = {
      name: String(form.get("name")).trim(),
      description: String(form.get("description")).trim(),
      neighborhood: String(form.get("neighborhood")).trim(),
      pickup: form.has("pickup"),
      delivery: form.has("delivery"),
    };
    if (!details.pickup && !details.delivery) {
      setMessage("Selecione retirada, entrega ou as duas modalidades.");
      return;
    }
    const slug = searchKey(details.name)
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 64)
      .replace(/^-|-$/g, "");
    if (!store && slug.length < 2) {
      setMessage("Informe um nome de loja com pelo menos duas letras ou números.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const db = storepromoClient();
      const table = db.from("storepromo_stores");
      const { error } = store
        ? await table.update(details).eq("id", store.id)
        : await table.insert({ ...details, owner_id: userId, slug });
      if (error) {
        setMessage(
          error.code === "23505"
            ? "Já existe uma loja para essa conta ou com esse endereço público."
            : "Não foi possível salvar a loja. Confira os dados e tente novamente.",
        );
        return;
      }
      const result = await db.rpc("storepromo_my_store").single();
      if (result.error) {
        setMessage("O cadastro foi salvo. Atualize o painel para consultar a situação da loja.");
        void profile.refetch();
        return;
      }
      setMessage(store ? "Perfil atualizado." : "Cadastro enviado para aprovação.");
      cache.setQueryData(profileKey, result.data);
      void cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] });
    } catch {
      setMessage("Não foi possível conectar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  if (profile.isPending) return <p role="status">Carregando loja…</p>;
  if (profile.isError)
    return (
      <p role="alert">
        Não foi possível carregar sua loja.{" "}
        <button type="button" onClick={() => void profile.refetch()}>
          Tentar novamente
        </button>
      </p>
    );

  return (
    <>
      {store && <p className="sp-demo">{statusLabels[store.status]}</p>}
      {store?.status === "approved" && (
        <Link className="sp-shop-link" to="/lojas/$slug" params={{ slug: store.slug }}>
          Ver perfil público da loja
        </Link>
      )}
      <form className="sp-form" onSubmit={saveStore}>
        <label>
          Nome da loja
          <input name="name" required minLength={2} maxLength={100} defaultValue={store?.name} />
        </label>
        <label>
          Bairro ou região
          <input name="neighborhood" required maxLength={100} defaultValue={store?.neighborhood} />
        </label>
        <label>
          Descrição
          <textarea
            name="description"
            rows={4}
            required
            maxLength={600}
            defaultValue={store?.description}
          />
        </label>
        <fieldset>
          <legend>Modalidades de atendimento</legend>
          <label>
            <input type="checkbox" name="pickup" defaultChecked={store?.pickup ?? true} /> Retirada
            na loja
          </label>
          <label>
            <input type="checkbox" name="delivery" defaultChecked={store?.delivery} /> Entrega
          </label>
        </fieldset>
        <div className="sp-form-actions">
          <button className="sp-button" disabled={busy}>
            {store ? "Salvar perfil" : "Enviar para aprovação"}
          </button>
        </div>
      </form>
      <SignOutButton />
      {message && (
        <p role="status" className="sp-message">
          {message}
        </p>
      )}
      {store && <ProductManager storeId={store.id} />}
    </>
  );
}
