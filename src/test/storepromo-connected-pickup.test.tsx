import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { ProductCheckout } from "@/components/storepromo/Checkout";
import { CartCheckout } from "@/components/storepromo/CartCheckout";
import { getDemoCatalog, useDemoStores } from "@/lib/storepromo-demo";
import { requestProductPayment } from "@/lib/storepromo-checkout";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("@/lib/storepromo", async (original) => ({
  ...(await original<typeof import("@/lib/storepromo")>()),
  demo: false,
}));
vi.mock("@/lib/storepromo-cart", () => ({
  useMarketViewer: () => "buyer",
  cartLineKey: (line: { productId: string }) => line.productId,
}));
vi.mock("@/lib/storepromo-buyer", async (original) => ({
  ...(await original<typeof import("@/lib/storepromo-buyer")>()),
  useBuyerProfile: () => ({}),
}));
vi.mock("@/lib/storepromo-checkout", () => ({
  requestProductPayment: vi.fn(async () => ({ error: "Pagamento simulado" })),
}));
vi.mock("@/components/storepromo/MarketTools", () => ({
  MarketToolPage: ({ children }: { children: React.ReactNode }) => children,
}));

it("envia a retirada futura do item selecionado no checkout conectado", async () => {
  function Fixture() {
    const catalog = getDemoCatalog(useDemoStores());
    const store = catalog.stores.find(({ id }) => id === "cafe")!;
    const product = catalog.products.find(({ id }) => id === "cafe-250")!;
    const line = { productId: product.id, variantId: null, quantity: 1 };
    return (
      <CartCheckout checkoutStore={store.id} rows={[{ store, product, line, price: 3290 }]}
        onBack={vi.fn()} onDemoSaved={vi.fn()} />
    );
  }
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><Fixture /></QueryClientProvider>);
  const submit = screen.getByRole("button", { name: "Ir para o pagamento" });
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Quem vai retirar", " Ana ");
  fill("Horário de retirada", "14:30");
  fill("Data de retirada", "2000-01-01");
  fireEvent.click(submit);
  expect(requestProductPayment).not.toHaveBeenCalled();
  fill("Data de retirada", "2099-04-20");
  fireEvent.click(submit);
  expect(await screen.findByText("Pagamento simulado")).toBeVisible();
  expect(requestProductPayment).toHaveBeenCalledWith(expect.objectContaining({
    productId: "cafe-250",
    fulfillment: { method: "pickup", pickup: { name: "Ana", date: "2099-04-20", time: "14:30" } },
  }));
  client.clear();
});

it("valida a retirada na compra direta e esconde os campos ao selecionar entrega", async () => {
  function Fixture() {
    const catalog = getDemoCatalog(useDemoStores());
    const shop = catalog.stores.find(({ id }) => id === "cafe")!;
    const product = catalog.products.find(({ id }) => id === "cafe-250")!;
    return <ProductCheckout product={{ ...product, variants: [] }} shop={shop} enabled />;
  }
  vi.mocked(requestProductPayment).mockClear();
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><Fixture /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Comprar agora" }));
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const submit = screen.getByRole("button", { name: "Continuar no Mercado Pago" });
  fill("Quem vai retirar", " Ana ");
  fill("Data de retirada", "2000-01-01");
  fill("Horário de retirada", "14:30");
  fireEvent.click(submit);
  expect(requestProductPayment).not.toHaveBeenCalled();
  fill("Como deseja receber?", "delivery");
  expect(screen.queryByLabelText("Quem vai retirar")).toBeNull();
  fill("Como deseja receber?", "pickup");
  fill("Data de retirada", "2099-04-20");
  fireEvent.click(submit);
  expect(await screen.findByText("Pagamento simulado")).toBeVisible();
  expect(requestProductPayment).toHaveBeenCalledWith(expect.objectContaining({
    productId: "cafe-250",
    fulfillment: { method: "pickup", pickup: { name: "Ana", date: "2099-04-20", time: "14:30" } },
  }));
  client.clear();
});

it("envia os produtos juntos com entrega e retirada na loja piloto", async () => {
  function Fixture() {
    const catalog = getDemoCatalog(useDemoStores());
    const store = catalog.stores.find(({ id }) => id === "cafe")!;
    const coffee = catalog.products.find(({ id }) => id === "cafe-250")!;
    const rows = [coffee, { ...coffee, id: "filters", name: "Filtros" }].map((product, i) => ({
      store, product, price: 1900, line: { productId: product.id, quantity: i+1, variantId: null },
    }));
    return <CartCheckout rows={rows} checkoutStore={store.id} onBack={vi.fn()} onDemoSaved={vi.fn()} />;
  }
  vi.mocked(requestProductPayment).mockClear();
  render(<QueryClientProvider client={new QueryClient()}><Fixture /></QueryClientProvider>);
  expect(screen.getByText(/Um único pagamento para os 2 itens/)).toBeVisible();
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Filtros", "delivery");
  fill("Quem vai retirar", "Ana");
  fill("Data de retirada", "2099-04-20");
  fill("Horário de retirada", "14:30");
  const form = screen.getByRole("button", { name: "Ir para o pagamento" }).closest("form")!;
  const address = {
    full_name: "Pessoa Teste", postal_code: "22010001", street: "Rua Teste", street_number: "12",
    neighborhood: "Centro", city: "Rio de Janeiro", state: "RJ",
  };
  for (const [name, value] of Object.entries(address)) {
    fireEvent.change(form.querySelector(`[name="${name}"]`)!, { target: { value } });
  }
  fireEvent.submit(form);
  expect(await screen.findByText("Pagamento simulado")).toBeVisible();
  expect(requestProductPayment).toHaveBeenCalledTimes(1);
  expect(requestProductPayment).toHaveBeenCalledWith(expect.objectContaining({
    items: [
      { product: "cafe-250", variant: null, quantity: 1, method: "pickup" },
      { product: "filters", variant: null, quantity: 2, method: "delivery" },
    ],
    address: expect.objectContaining(address),
    pickup: { name: "Ana", date: "2099-04-20", time: "14:30" },
  }));
});
