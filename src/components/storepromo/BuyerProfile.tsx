import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { brazilianStates } from "@/lib/storepromo-address";
import {
  buyerProfileKey,
  buyerProfileNeedsMigration,
  exampleBuyer,
  readBuyerProfileForm,
  saveBuyerProfile,
  showPostalCode,
  useBuyerProfile,
} from "@/lib/storepromo-buyer";
import type { BuyerProfileDetails } from "@/lib/storepromo-buyer";
import { demo } from "@/lib/storepromo";
import { clearCheckoutProduct, readCheckoutProduct } from "@/lib/storepromo-checkout";

export function BuyerAddress({ profile }: { profile: BuyerProfileDetails }) {
  return (
    <div>
      <strong>{profile.full_name}</strong>
      <p>
        {profile.street}, {profile.street_number}
        {profile.address_complement ? " · " + profile.address_complement : ""}
      </p>
      <p>
        {profile.neighborhood} · {profile.city}/{profile.state} ·{" "}
        {showPostalCode(profile.postal_code)}
      </p>
    </div>
  );
}

export function BuyerProfile({ buyerId }: { buyerId: string }) {
  const cache = useQueryClient();
  const query = useBuyerProfile(buyerId);
  const [editing, setEditing] = useState(false);
  const [example, setExample] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const details = readBuyerProfileForm(new FormData(event.currentTarget));
    setError("");
    if (!details.success) {
      setError("Confira o nome completo e os campos do endereço.");
      return;
    }
    setBusy(true);
    try {
      const result = await saveBuyerProfile(details.data);
      cache.setQueryData(buyerProfileKey(buyerId), result);
      setEditing(false);
      setExample(false);
      setSaved(true);
    } catch {
      setError("Não foi possível salvar seu cadastro. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  if (query.isPending) return <p role="status">Carregando cadastro…</p>;
  if (query.isError) {
    return (
      <p role="alert">
        {buyerProfileNeedsMigration(query.error)
          ? "O cadastro do comprador será liberado após atualizar o Supabase."
          : "Não foi possível carregar seu cadastro."}{" "}
        <button type="button" onClick={() => void query.refetch()}>
          Tentar novamente
        </button>
      </p>
    );
  }
  return (
    <section className="grid gap-2" aria-label="Cadastro do comprador">
      <h2>{query.data ? "Dados do comprador" : "Complete seu cadastro"}</h2>
      {saved && <p role="status">Cadastro salvo.</p>}
      {query.data && !editing ? (
        <>
          <BuyerAddress profile={query.data} />
          <CheckoutReturn />
          <button
            className="sp-outline w-fit"
            type="button"
            onClick={() => {
              setEditing(true);
              setSaved(false);
            }}
          >
            Editar cadastro
          </button>
        </>
      ) : (
        <>
          <p>Informe seu nome completo e endereço para usar nas compras.</p>
          {demo && !example && (
            <button
              type="button"
              className="sp-outline w-fit"
              disabled={busy}
              onClick={() => setExample(true)}
            >
              Usar dados de exemplo
            </button>
          )}
          <ProfileForm
            key={example ? "example" : "profile"}
            details={example ? exampleBuyer : query.data}
            busy={busy}
            onSubmit={save}
          />
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}

function CheckoutReturn() {
  const [target, setTarget] = useState<ReturnType<typeof readCheckoutProduct>>(null);
  useEffect(() => setTarget(readCheckoutProduct()), []);
  if (!target) return null;
  return (
    <Link
      className="sp-button w-fit"
      to="/lojas/$slug"
      params={{ slug: target.slug }}
      hash={"produto-" + target.productId}
      hashScrollIntoView={false}
      onClick={clearCheckoutProduct}
    >
      Voltar ao produto
    </Link>
  );
}

function ProfileForm({
  details,
  busy,
  onSubmit,
}: {
  details: BuyerProfileDetails | null;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="sp-form" onSubmit={onSubmit}>
      <label>
        Nome completo
        <input
          name="full_name"
          autoComplete={demo ? "off" : "name"}
          minLength={2}
          maxLength={120}
          defaultValue={details?.full_name}
          required
        />
      </label>
      <label>
        CEP
        <input
          name="postal_code"
          inputMode="numeric"
          autoComplete={demo ? "off" : "postal-code"}
          pattern="[0-9]{5}-?[0-9]{3}"
          title="Informe oito dígitos, com hífen opcional"
          maxLength={9}
          defaultValue={details ? showPostalCode(details.postal_code) : ""}
          required
        />
      </label>
      <label>
        Rua ou avenida
        <input
          name="street"
          autoComplete={demo ? "off" : "address-line1"}
          maxLength={140}
          defaultValue={details?.street}
          required
        />
      </label>
      <label>
        Número
        <input name="street_number" maxLength={20} defaultValue={details?.street_number} required />
      </label>
      <label>
        Complemento (opcional)
        <input
          name="address_complement"
          autoComplete={demo ? "off" : "address-line2"}
          maxLength={100}
          defaultValue={details?.address_complement ?? ""}
        />
      </label>
      <label>
        Bairro
        <input name="neighborhood" maxLength={100} defaultValue={details?.neighborhood} required />
      </label>
      <label>
        Cidade
        <input
          name="city"
          autoComplete={demo ? "off" : "address-level2"}
          maxLength={100}
          defaultValue={details?.city}
          required
        />
      </label>
      <label>
        Estado (UF)
        <select
          name="state"
          autoComplete={demo ? "off" : "address-level1"}
          defaultValue={details?.state ?? ""}
          required
        >
          <option value="">Selecione a UF</option>
          {brazilianStates.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
      </label>
      <button className="sp-button" disabled={busy}>
        {busy ? "Salvando…" : "Salvar cadastro"}
      </button>
    </form>
  );
}
