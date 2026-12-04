import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { ProductManager } from "@/components/storepromo/ProductManager";

const mocked = vi.hoisted(() => ({
  readMerchantProducts: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  select: vi.fn(),
  single: vi.fn(),
}));

vi.mock("@/lib/storepromo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storepromo")>()),
  readMerchantProducts: mocked.readMerchantProducts,
  storepromoClient: () => ({ from: () => ({ update: mocked.update }) }),
}));

const item = {
  id: "coffee",
  name: "Café Especial",
  price_cents: 3990,
  stock: 10,
  active: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocked.readMerchantProducts.mockResolvedValue({ items: [item], offersAvailable: true });
  mocked.update.mockReturnValue({ eq: mocked.eq });
  mocked.eq.mockReturnValue({ eq: mocked.eq, select: mocked.select });
  mocked.select.mockReturnValue({ single: mocked.single });
  mocked.single.mockResolvedValue({ error: null });
});

function openManager() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProductManager storeId="store-one" />
    </QueryClientProvider>,
  );
}

it("valida o preço e salva a oferta no produto existente da própria loja", async () => {
  openManager();
  const row = await screen.findByRole("listitem");
  fireEvent.click(within(row).getByText("Editar categoria e oferta"));
  fireEvent.change(within(row).getByLabelText("Categoria"), { target: { value: "gastronomia" } });
  const price = within(row).getByLabelText(/Preço promocional em reais/);
  fireEvent.change(price, { target: { value: "50,00" } });
  fireEvent.click(within(row).getByRole("button", { name: "Salvar oferta" }));
  expect(await screen.findByText(/menor que o preço normal/)).toBeVisible();
  expect(mocked.update).not.toHaveBeenCalled();

  fireEvent.change(price, { target: { value: "32,90" } });
  fireEvent.click(within(row).getByRole("button", { name: "Salvar oferta" }));
  expect(await screen.findByText("Categoria e oferta atualizadas.")).toBeVisible();
  expect(mocked.update).toHaveBeenCalledWith({ category: "gastronomia", sale_price_cents: 3290 });
  expect(mocked.eq).toHaveBeenCalledWith("id", "coffee");
  expect(mocked.eq).toHaveBeenCalledWith("store_id", "store-one");

  fireEvent.change(price, { target: { value: "" } });
  fireEvent.click(within(row).getByRole("button", { name: "Salvar oferta" }));
  await waitFor(() =>
    expect(mocked.update).toHaveBeenLastCalledWith({
      category: "gastronomia",
      sale_price_cents: null,
    }),
  );
});

it("continua exibindo produtos quando a migração de ofertas está pendente", async () => {
  mocked.readMerchantProducts.mockResolvedValue({ items: [item], offersAvailable: false });
  openManager();
  expect(await screen.findByText("Café Especial")).toBeVisible();
  expect(screen.queryByText("Editar categoria e oferta")).toBeNull();
});
