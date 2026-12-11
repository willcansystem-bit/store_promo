import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  brazilianStates,
  findAddressByCep,
  type BuyerAddressFields,
} from "@/lib/storepromo-address";
import { BuyerCityField } from "./BuyerCityField";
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

export function BuyerProfile({
  buyerId,
  startAddressRegistration = false,
}: {
  buyerId: string;
  startAddressRegistration?: boolean;
}) {
  const cache = useQueryClient();
  const query = useBuyerProfile(buyerId);
  const [editing, setEditing] = useState<boolean>();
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
          ? "Sua conta está ativa. O formulário de nome e endereço está temporariamente indisponível."
          : "Não foi possível carregar seu cadastro."}{" "}
        <button type="button" onClick={() => void query.refetch()}>
          Tentar novamente
        </button>
      </p>
    );
  }
  const showForm = editing ?? (startAddressRegistration && !query.data);

  return (
    <section className="grid gap-2" aria-label="Cadastro do comprador">
      <h2>{query.data ? "Dados do comprador" : showForm ? "Complete seu cadastro" : "Endereço"}</h2>
      {saved && <p role="status">Cadastro salvo.</p>}
      {!showForm ? (
        <>
          {query.data && (
            <>
              <BuyerAddress profile={query.data} />
              <CheckoutReturn />
            </>
          )}
          <button
            className="sp-outline w-fit"
            type="button"
            onClick={() => {
              setEditing(true);
              setSaved(false);
            }}
          >
            {query.data ? "Editar cadastro" : "Adicionar endereço"}
          </button>
        </>
      ) : (
        <>
          <p>Informe seu nome e endereço para as compras. Só o complemento é opcional.</p>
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
          <button
            className="sp-outline w-fit"
            type="button"
            disabled={busy}
            onClick={() => {
              setEditing(false);
              setExample(false);
              setError("");
            }}
          >
            Cancelar
          </button>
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
      <BuyerAddressInputs details={details} />
      <button className="sp-button" disabled={busy}>
        {busy ? "Salvando…" : "Salvar cadastro"}
      </button>
    </form>
  );
}

export function BuyerAddressInputs({ details }: { details: BuyerProfileDetails | null }) {
  const cepId = useId();
  const [postalCode, setPostalCode] = useState(details?.postal_code ?? "");
  const [cepEdited, setCepEdited] = useState(false);
  const initialAddress: BuyerAddressFields = {
    street: details?.street ?? "",
    neighborhood: details?.neighborhood ?? "",
    city: details?.city ?? "",
    state: details?.state ?? "",
  };
  const [address, setAddress] = useState(initialAddress);
  const lastLookup = useRef<BuyerAddressFields | null>(details ? initialAddress : null);
  const editedFields = useRef(new Set<keyof BuyerAddressFields>());
  const lookupEnabled = cepEdited && postalCode.length === 8;
  const lookup = useQuery({
    queryKey: ["storepromo", "address-by-cep", postalCode],
    queryFn: ({ signal }) => findAddressByCep(postalCode, signal),
    enabled: lookupEnabled,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    const found = lookup.data;
    if (!lookupEnabled || !found) return;
    lastLookup.current = found;
    const edited = new Set(editedFields.current);
    setAddress((current) => {
      const next = { ...current };
      for (const field of Object.keys(found) as (keyof BuyerAddressFields)[]) {
        if (!edited.has(field) && found[field]) next[field] = found[field];
      }
      return next;
    });
  }, [lookupEnabled, lookup.data]);

  function changeCep(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    if (digits === postalCode) return;
    const previous = lastLookup.current;
    if (previous) {
      const unchanged = (Object.keys(previous) as (keyof BuyerAddressFields)[]).filter(
        (field) => !editedFields.current.has(field),
      );
      setAddress((current) => {
        const next = { ...current };
        for (const field of unchanged) {
          if (next[field] === previous[field]) next[field] = "";
        }
        return next;
      });
      lastLookup.current = null;
    }
    editedFields.current.clear();
    setPostalCode(digits);
    setCepEdited(true);
  }

  function changeAddress(field: keyof BuyerAddressFields, value: string) {
    editedFields.current.add(field);
    setAddress((current) => ({ ...current, [field]: value }));
  }

  const lookupNote = !lookupEnabled
    ? ""
    : lookup.isPending
      ? "Buscando endereço…"
      : lookup.isError
        ? "Não foi possível consultar o CEP. Você pode preencher o endereço manualmente."
        : lookup.data === null
          ? "CEP não encontrado. Preencha o endereço manualmente."
          : "";

  return (
    <>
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
          aria-describedby={lookupNote ? cepId : undefined}
          value={postalCode.length > 5 ? showPostalCode(postalCode) : postalCode}
          onChange={(event) => changeCep(event.currentTarget.value)}
          required
        />
      </label>
      {lookupNote && (
        <p id={cepId} className="sp-demo" role="status">
          {lookupNote}
        </p>
      )}
      <label>
        Rua ou avenida
        <input
          name="street"
          autoComplete={demo ? "off" : "address-line1"}
          maxLength={140}
          value={address.street}
          onChange={(event) => changeAddress("street", event.currentTarget.value)}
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
        <input
          name="neighborhood"
          maxLength={100}
          value={address.neighborhood}
          onChange={(event) => changeAddress("neighborhood", event.currentTarget.value)}
          required
        />
      </label>
      <BuyerCityField
        city={address.city}
        autoComplete={demo ? "off" : "address-level2"}
        onChange={(value) => changeAddress("city", value)}
        onSelect={({ name, state }) => {
          changeAddress("city", name);
          changeAddress("state", state);
        }}
      />
      <label>
        Estado (UF)
        <select
          name="state"
          autoComplete={demo ? "off" : "address-level1"}
          value={address.state}
          onChange={(event) => changeAddress("state", event.currentTarget.value)}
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
    </>
  );
}
