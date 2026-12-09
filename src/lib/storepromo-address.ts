import { z } from "zod";

export const brazilianStates = [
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
] as const;

export type BuyerAddressFields = {
  street: string;
  neighborhood: string;
  city: string;
  state: string;
};

const viaCepAddress = z.object({
  logradouro: z.string().trim().max(140),
  bairro: z.string().trim().max(100),
  localidade: z.string().trim().min(1).max(100),
  uf: z.enum(brazilianStates),
});

export async function findAddressByCep(
  cep: string,
  signal: AbortSignal,
): Promise<BuyerAddressFields | null> {
  if (!/^[0-9]{8}$/.test(cep)) return null;
  const response = await fetch("https://viacep.com.br/ws/" + cep + "/json/", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
  });
  if (!response.ok) throw new Error("Não foi possível consultar o CEP.");
  const data: unknown = await response.json();
  if (
    data &&
    typeof data === "object" &&
    "erro" in data &&
    (data.erro === true || data.erro === "true")
  ) {
    return null;
  }
  const address = viaCepAddress.parse(data);
  return {
    street: address.logradouro,
    neighborhood: address.bairro,
    city: address.localidade,
    state: address.uf,
  };
}

export async function loadBrazilianCities() {
  const { default: byState } = await import("./storepromo-municipios.json");
  return Object.entries(byState).flatMap(([state, names]) =>
    names.map((name) => ({ name, state, search: normalizeCityName(name) })),
  );
}

export type BrazilianCity = Awaited<ReturnType<typeof loadBrazilianCities>>[number];

export function normalizeCityName(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}
