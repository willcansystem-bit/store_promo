import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProductManager } from "@/components/storepromo/ProductManager";
import type { Registration } from "@/lib/storepromo";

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

afterEach(() => vi.useRealTimers());

function openManager(storeStatus: Registration["status"] = "approved") {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProductManager storeId="store-one" storeStatus={storeStatus} availability={{ pickup: true, delivery: true }} />
    </QueryClientProvider>,
  );
}

it.each([
  ["approved", "Publicado"],
  ["pending", "Ativo · aguardando aprovação da loja"],
  ["suspended", "Ativo · loja suspensa"],
] as const)("mostra a publicação conforme o status %s da loja", async (storeStatus, label) => {
  mocked.readMerchantProducts.mockResolvedValue({
    items: [item, { ...item, id: "draft", active: false }],
    offersAvailable: true,
  });
  openManager(storeStatus);
  const [active, draft] = await screen.findAllByRole("listitem");
  expect(active).toHaveTextContent(label);
  expect(draft).toHaveTextContent("Rascunho");
});

it("permite trocar a modalidade do produto nas opções habilitadas da loja", async () => {
  mocked.readMerchantProducts.mockResolvedValue({
    items: [{ ...item, fulfillment_mode: "pickup" }], offersAvailable: true, fulfillmentAvailable: true,
  });
  openManager();
  const row = within(await screen.findByRole("listitem"));
  fireEvent.click(row.getByText("Editar entrega e retirada"));
  const choices = row.getByRole("combobox", { name: "Entrega e retirada do produto" });
  expect(choices).toHaveValue("pickup");
  fireEvent.change(choices, { target: { value: "delivery" } });
  fireEvent.click(row.getByRole("button", { name: "Salvar modalidade" }));
  expect(await screen.findByText("Modalidade do produto atualizada.")).toBeVisible();
  expect(mocked.update).toHaveBeenCalledWith({ fulfillment_mode: "delivery" });
  expect(mocked.eq).toHaveBeenCalledWith("store_id", "store-one");
});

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

it("grava o fim da promoção no horário de Brasília e impede um novo prazo vencido", async () => {
  vi.setSystemTime(new Date("2026-12-09T15:00:00Z"));
  mocked.readMerchantProducts.mockResolvedValue({
    items: [item], offersAvailable: true, dailyPromotionsAvailable: true, promotionExpiryAvailable: true,
  });
  openManager();
  const row = within(await screen.findByRole("listitem"));
  fireEvent.click(row.getByText("Editar categoria e oferta"));
  const expiry = row.getByLabelText(/Fim da promoção/);
  const save = row.getByRole("button", { name: "Salvar oferta" });

  fireEvent.change(expiry, { target: { value: "2026-12-09T12:10" } });
  fireEvent.click(save);
  expect(await screen.findByText(/Defina um preço promocional ou um selo/)).toBeVisible();
  expect(mocked.update).not.toHaveBeenCalled();
  fireEvent.change(row.getByLabelText(/Preço promocional em reais/), { target: { value: "32,90" } });

  fireEvent.change(expiry, { target: { value: "2026-12-09T11:59" } });
  fireEvent.click(save);
  expect(await screen.findByText(/Escolha um fim no futuro/)).toBeVisible();
  expect(mocked.update).not.toHaveBeenCalled();

  fireEvent.change(expiry, { target: { value: "2026-12-09T12:10" } });
  fireEvent.click(save);
  expect(await screen.findByText("Categoria e oferta atualizadas.")).toBeVisible();
  expect(mocked.update).toHaveBeenCalledWith({
    category: null, sale_price_cents: 3290,
    promotion_date: null, promotion_label: null, promotion_expires_at: "2026-12-09T15:10:00.000Z",
  });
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
