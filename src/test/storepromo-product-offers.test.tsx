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
  maybeSingle: vi.fn(),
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
  mocked.select.mockReturnValue({ single: mocked.single, maybeSingle: mocked.maybeSingle });
  mocked.single.mockResolvedValue({ error: null });
  mocked.maybeSingle.mockResolvedValue({ error: null, data: { id: item.id } });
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

it("grava a data e o selo do lojista e limpa os dois ao desmarcar a promoção", async () => {
  mocked.readMerchantProducts.mockResolvedValue({
    items: [item], offersAvailable: true, dailyPromotionsAvailable: true,
  });
  openManager();
  const row = within(await screen.findByRole("listitem"));
  fireEvent.click(row.getByText("Editar categoria e oferta"));
  const toggle = row.getByRole("checkbox", { name: "Promoção do dia" });
  const save = row.getByRole("button", { name: "Salvar oferta" });
  fireEvent.click(toggle);
  fireEvent.change(row.getByLabelText("Dia da promoção"), { target: { value: "" } });
  fireEvent.click(save);
  expect(await screen.findByText(/Escolha o dia da promoção/)).toBeVisible();
  expect(mocked.update).not.toHaveBeenCalled();
  fireEvent.change(row.getByLabelText("Dia da promoção"), { target: { value: "2026-12-09" } });
  fireEvent.change(row.getByLabelText("Texto do selo (opcional)"), {
    target: { value: "  Especial da casa  " },
  });
  fireEvent.click(save);
  expect(await screen.findByText("Categoria e oferta atualizadas.")).toBeVisible();
  expect(mocked.update).toHaveBeenLastCalledWith(expect.objectContaining({
    promotion_date: "2026-12-09", promotion_label: "Especial da casa",
  }));
  fireEvent.click(toggle);
  fireEvent.click(save);
  await waitFor(() => expect(mocked.update).toHaveBeenLastCalledWith(expect.objectContaining({
    promotion_date: null, promotion_label: null,
  })));
});

it("salva variantes com o estoque total e a revisão do produto", async () => {
  mocked.readMerchantProducts.mockResolvedValue({
    items: [{ ...item, inventory_revision: 2, variants: [] }],
    offersAvailable: true,
  });
  openManager();

  const row = await screen.findByRole("listitem");
  fireEvent.click(within(row).getByText("Editar estoque e variantes"));
  const add = within(row).getByRole("button", { name: "Adicionar variante" });
  fireEvent.click(add);
  fireEvent.click(add);
  const first = within(within(row).getByRole("group", { name: "Variante 1" }));
  const second = within(within(row).getByRole("group", { name: "Variante 2" }));
  fireEvent.change(first.getByLabelText("Nome da variante"), { target: { value: "Em grãos" } });
  fireEvent.change(second.getByLabelText("Nome da variante"), { target: { value: "EM GRÃOS " } });
  const save = within(row).getByRole("button", { name: "Salvar estoque" });
  fireEvent.click(save);
  expect(screen.getByRole("alert")).toHaveTextContent("Informe um nome diferente");
  expect(mocked.update).not.toHaveBeenCalled();

  fireEvent.change(second.getByLabelText("Nome da variante"), { target: { value: "Moído" } });
  fireEvent.change(first.getByLabelText("Quantidade da variante"), { target: { value: "6" } });
  fireEvent.click(save);
  expect(await screen.findByText("Estoque atualizado.")).toBeVisible();
  expect(mocked.update).toHaveBeenCalledWith({
    stock: 6,
    variants: [
      { id: expect.any(String), name: "Em grãos", stock: 6 },
      { id: expect.any(String), name: "Moído", stock: 0 },
    ],
  });
  expect(mocked.eq).toHaveBeenCalledWith("inventory_revision", 2);
});

it("não transfere automaticamente o saldo das variantes removidas", async () => {
  mocked.readMerchantProducts.mockResolvedValue({
    items: [
      {
        ...item,
        inventory_revision: 2,
        variants: [{ id: "beans", name: "Em grãos", stock: 10 }],
      },
    ],
    offersAvailable: true,
  });
  openManager();

  const row = await screen.findByRole("listitem");
  fireEvent.click(within(row).getByText("Editar estoque e variantes"));
  fireEvent.click(within(row).getByRole("button", { name: "Remover variante 1" }));
  expect(within(row).getByLabelText("Quantidade em estoque")).toHaveValue(0);
  fireEvent.click(within(row).getByRole("button", { name: "Salvar estoque" }));
  expect(await screen.findByText("Estoque atualizado.")).toBeVisible();
  expect(mocked.update).toHaveBeenCalledWith({ stock: 0, variants: [] });
});

it("marca um produto feito sob pedido sem exigir estoque e preserva os nomes das variantes", async () => {
  const variant = { id: "beans", name: "Em grãos", stock: 10 };
  mocked.readMerchantProducts.mockResolvedValue({
    items: [{ ...item, inventory_revision: 2, variants: [variant] }],
    offersAvailable: true,
    madeToOrderAvailable: true,
  });
  openManager();
  const row = await screen.findByRole("listitem");
  fireEvent.click(within(row).getByText("Editar estoque e variantes"));
  fireEvent.click(within(row).getByRole("checkbox", { name: "Feito sob pedido" }));
  expect(within(row).getByLabelText("Quantidade da variante")).toBeDisabled();
  fireEvent.click(within(row).getByRole("button", { name: "Salvar estoque" }));
  expect(await screen.findByText("Estoque atualizado.")).toBeVisible();
  expect(mocked.update).toHaveBeenCalledWith({
    stock: 0,
    variants: [{ ...variant, stock: 0 }],
    made_to_order: true,
  });
});

it("avisa quando outra sessão atualiza o estoque durante a edição", async () => {
  mocked.readMerchantProducts.mockResolvedValue({
    items: [{ ...item, inventory_revision: 2, variants: [] }],
    offersAvailable: true,
  });
  mocked.maybeSingle.mockResolvedValue({ error: null, data: null });
  openManager();

  const row = await screen.findByRole("listitem");
  fireEvent.click(within(row).getByText("Editar estoque e variantes"));
  fireEvent.click(within(row).getByRole("button", { name: "Salvar estoque" }));
  expect(await screen.findByText(/O estoque mudou desde a abertura/)).toBeVisible();
});

it("continua exibindo produtos quando a migração de ofertas está pendente", async () => {
  mocked.readMerchantProducts.mockResolvedValue({ items: [item], offersAvailable: false });
  openManager();
  expect(await screen.findByText("Café Especial")).toBeVisible();
  expect(screen.queryByText("Editar categoria e oferta")).toBeNull();
});
