import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BuyerProfile } from "@/components/storepromo/BuyerProfile";
import { demoBuyerId } from "@/lib/storepromo-buyer";

vi.mock("@/lib/storepromo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storepromo")>()),
  demo: true,
}));

const petropolis = {
  logradouro: "Rua do Imperador",
  bairro: "Centro",
  localidade: "Petrópolis",
  uf: "RJ",
};

function mountProfile() {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <BuyerProfile buyerId={demoBuyerId} startAddressRegistration />
    </QueryClientProvider>,
  );
  return screen.findByRole("heading", { name: "Complete seu cadastro" });
}

beforeEach(() => {
  sessionStorage.removeItem("storepromo:demo-buyer-profile");
});
afterEach(() => vi.unstubAllGlobals());

it("preenche o endereço com oito dígitos e marca todos os campos obrigatórios", async () => {
  const fetchCep = vi.fn().mockResolvedValue(Response.json(petropolis));
  vi.stubGlobal("fetch", fetchCep);
  await mountProfile();
  const cep = screen.getByLabelText("CEP");
  fireEvent.change(cep, { target: { value: "2562000" } });
  expect(fetchCep).not.toHaveBeenCalled();
  fireEvent.change(cep, { target: { value: "25620000" } });
  await waitFor(() => expect(screen.getByLabelText("Cidade")).toHaveValue("Petrópolis"));
  expect(cep).toHaveValue("25620-000");
  expect(fetchCep).toHaveBeenCalledExactlyOnceWith("https://viacep.com.br/ws/25620000/json/", {
    signal: expect.any(AbortSignal),
  });
  expect(screen.getByLabelText("Rua ou avenida")).toHaveValue("Rua do Imperador");
  expect(screen.getByLabelText("Bairro")).toHaveValue("Centro");
  expect(screen.getByLabelText("Estado (UF)")).toHaveValue("RJ");
  expect(screen.getByLabelText("Número")).toHaveValue("");
  for (const label of [
    "Nome completo",
    "CEP",
    "Rua ou avenida",
    "Número",
    "Bairro",
    "Cidade",
    "Estado (UF)",
  ]) {
    expect(screen.getByLabelText(label)).toBeRequired();
  }
  expect(screen.getByLabelText("Complemento (opcional)")).not.toBeRequired();
});

it("sugere a cidade pelo prefixo e preenche a UF ao selecionar com o teclado", async () => {
  await mountProfile();
  const city = screen.getByRole("combobox", { name: "Cidade" });
  fireEvent.change(city, { target: { value: "petrop" } });
  expect(await screen.findByRole("option", { name: "Petrópolis RJ" })).toBeVisible();
  fireEvent.keyDown(city, { key: "ArrowDown" });
  fireEvent.keyDown(city, { key: "Enter" });
  expect(city).toHaveValue("Petrópolis");
  expect(screen.getByLabelText("Estado (UF)")).toHaveValue("RJ");
  expect(city).toHaveAttribute("aria-expanded", "false");
});

it("conserva a rua digitada enquanto o CEP ainda está sendo consultado", async () => {
  let finish!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  vi.stubGlobal("fetch", vi.fn().mockReturnValue(response));
  await mountProfile();
  fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "25620000" } });
  expect(await screen.findByText("Buscando endereço…")).toBeVisible();
  const street = screen.getByLabelText("Rua ou avenida");
  fireEvent.change(street, { target: { value: "Rua ajustada" } });
  await act(async () => {
    finish(Response.json(petropolis));
  });
  await waitFor(() => expect(screen.getByLabelText("Cidade")).toHaveValue("Petrópolis"));
  expect(street).toHaveValue("Rua ajustada");
});

it("permite preencher o endereço quando o CEP não é encontrado", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ erro: "true" })));
  await mountProfile();
  fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "99999999" } });
  expect(await screen.findByText(/CEP não encontrado/)).toBeVisible();
  const street = screen.getByLabelText("Rua ou avenida");
  expect(street).toBeEnabled();
  fireEvent.change(street, { target: { value: "Rua preenchida à mão" } });
  expect(street).toHaveValue("Rua preenchida à mão");
});
