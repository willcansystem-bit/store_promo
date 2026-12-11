import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { DemoSeller } from "./DemoProfiles";
import { ProductManager } from "./ProductManager";
import { MarketFrame } from "./MarketFrame";
import { StoreProfilePhoto } from "./StoreProfilePhoto";
import { StoreLocationFields } from "./StoreLocationFields";
import { SellerOrders } from "./SellerOrders";
import { demo, readSellerProfile, searchKey, storepromoClient } from "@/lib/storepromo";
import { GoogleAccess, SignOutButton, useMarketSession } from "./AccountAccess";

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
          {demo ? <DemoSeller /> : <SellerAccount />}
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
    <GoogleAccess
      path="/vender"
      loginFailed={session.loginFailed}
      description="Use sua conta Google para cadastrar ou atualizar sua loja."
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
    queryFn: readSellerProfile,
  });
  const store = profile.data?.store;
  const locationAvailable = profile.data?.locationAvailable ?? false;

  async function saveStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profile.isPending || profile.isError) return;
    const form = new FormData(event.currentTarget);
    const textField = (name: string) => String(form.get(name) ?? "").trim();
    const publishAddress = form.has("publish_address");
    const location = locationAvailable
      ? {
          city: textField("city"),
          state: textField("state"),
          opening_hours: textField("opening_hours") || null,
          postal_code: publishAddress ? textField("postal_code").replace("-", "") : null,
          street: publishAddress ? textField("street") : null,
          street_number: publishAddress ? textField("street_number") : null,
          address_complement: publishAddress ? textField("address_complement") || null : null,
        }
      : {};
    if (locationAvailable && (!location.city || !location.state)) {
      setMessage("Informe a cidade e o estado da loja.");
      return;
    }
    if (
      publishAddress &&
      (!location.street ||
        !location.street_number ||
        !/^[0-9]{8}$/.test(location.postal_code ?? ""))
    ) {
      setMessage("Informe o CEP, a rua e o número do endereço comercial.");
      return;
    }
    const details = {
      ...location,
      name: textField("name"),
      description: textField("description"),
      neighborhood: textField("neighborhood"),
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
      setMessage(store ? "Perfil atualizado." : "Cadastro enviado para aprovação.");
      void cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] });
      const result = await profile.refetch();
      if (result.isError || !result.data?.store) {
        setMessage("O cadastro foi salvo. Atualize o painel para consultar a situação da loja.");
      }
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
      {store && (profile.data?.photoAvailable ? (
        <StoreProfilePhoto
          key={store.id}
          store={store}
          onStale={() => void profile.refetch()}
          onSaved={(avatar_path, avatar_url) => {
            cache.setQueryData<Awaited<ReturnType<typeof readSellerProfile>>>(profileKey, (current) =>
              current?.store ? { ...current, store: { ...current.store, avatar_path, avatar_url } } : current,
            );
            void cache.invalidateQueries({ queryKey: ["storepromo", "catalog"] });
          }}
        />
      ) : (
        <p className="sp-demo">A foto do perfil depende da atualização do Supabase.</p>
      ))}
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
        <StoreLocationFields key={store?.id ?? "new"} store={store} available={locationAvailable} />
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
      {store && <SellerOrders storeId={store.id} />}
      {store && <ProductManager storeId={store.id} storeStatus={store.status} availability={store} />}
    </>
  );
}
