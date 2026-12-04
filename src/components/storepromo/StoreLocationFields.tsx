import { useState } from "react";
import type { StoreLocation } from "@/lib/storepromo";

const states = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

export function StoreLocationFields({
  store,
  available,
}: {
  store: StoreLocation | null | undefined;
  available: boolean;
}) {
  const [publishAddress, setPublishAddress] = useState(Boolean(store?.street));

  return (
    <fieldset disabled={!available}>
      <legend>Localização e horários</legend>
      {!available && <p>Os novos campos serão liberados após atualizar o Supabase.</p>}
      <div className="grid w-full gap-3">
        <label className="grid gap-1">
          Cidade
          <input
            name="city"
            autoComplete="address-level2"
            required
            maxLength={100}
            defaultValue={store?.city ?? ""}
          />
        </label>
        <label className="grid gap-1">
          Estado (UF)
          <select
            name="state"
            className="rounded-xl border border-border bg-background p-2"
            autoComplete="address-level1"
            required
            defaultValue={store?.state ?? ""}
          >
            <option value="">Selecione a UF</option>
            {states.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Horário de atendimento (opcional)
          <input
            name="opening_hours"
            maxLength={200}
            placeholder="Seg. a sáb., das 9h às 18h"
            defaultValue={store?.opening_hours ?? ""}
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            name="publish_address"
            type="checkbox"
            checked={publishAddress}
            onChange={(event) => setPublishAddress(event.target.checked)}
          />
          Exibir endereço comercial completo
        </label>
        <p>Quando habilitado, o endereço ficará visível no perfil público da loja.</p>
        <div className={publishAddress ? "sp-form" : "hidden"} hidden={!publishAddress}>
          <label>
            CEP
            <input
              name="postal_code"
              autoComplete="postal-code"
              inputMode="numeric"
              pattern="[0-9]{5}-?[0-9]{3}"
              title="Informe oito dígitos, com hífen opcional"
              required={publishAddress}
              disabled={!publishAddress}
              maxLength={9}
              defaultValue={store?.postal_code ?? ""}
            />
          </label>
          <label>
            Rua ou avenida
            <input
              name="street"
              autoComplete="address-line1"
              required={publishAddress}
              disabled={!publishAddress}
              maxLength={140}
              defaultValue={store?.street ?? ""}
            />
          </label>
          <label>
            Número
            <input
              name="street_number"
              required={publishAddress}
              disabled={!publishAddress}
              maxLength={20}
              defaultValue={store?.street_number ?? ""}
            />
          </label>
          <label>
            Complemento (opcional)
            <input
              name="address_complement"
              autoComplete="address-line2"
              disabled={!publishAddress}
              maxLength={100}
              defaultValue={store?.address_complement ?? ""}
            />
          </label>
        </div>
      </div>
    </fieldset>
  );
}
