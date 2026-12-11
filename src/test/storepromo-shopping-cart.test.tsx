import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Promo } from "@/components/storepromo/Marketplace";
import { ShoppingCartPage } from "@/components/storepromo/ShoppingCart";
import { CartCheckout } from "@/components/storepromo/CartCheckout";
import { DemoCheckoutOrders } from "@/components/storepromo/Checkout";
import { getDemoCatalog, useDemoStores } from "@/lib/storepromo-demo";
import { readDemoOrders } from "@/lib/storepromo-demo-orders";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

const cartKey = "storepromo:cart:demo-buyer";
const coffee = "Café Especial 250 g";
const ceramics = "Duo de Xícaras em Cerâmica";
const futurePickupDate = (new Date().getFullYear() + 1) + "-06-01";

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  sessionStorage.clear();
  localStorage.setItem(
    cartKey,
    JSON.stringify([
      { productId: "cafe-250", variantId: "6e2e0fa6-12cd-4c8e-af9a-21d2a9784288", quantity: 2 },
      { productId: "xicara-2", variantId: null, quantity: 1 },
      { productId: "removed-example", variantId: null, quantity: 1 },
    ]),
  );
});

afterEach(() => {
  localStorage.removeItem(cartKey);
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderCart() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShoppingCartPage />
    </QueryClientProvider>,
  );
}

it.each([
  ["normal", "Produto adicionado ao carrinho."],
  ["local bloqueado", "Produto adicionado ao carrinho desta aba. Mantenha a aba aberta."],
] as const)("preserva a oferta da Promo ao voltar ao carrinho com armazenamento %s", async (mode, message) => {
  if (mode === "local bloqueado") {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (this === localStorage && key === cartKey) throw new DOMException("Storage blocked");
      setItem.call(this, key, value);
    });
  }

  const client = new QueryClient();
  const { rerender } = render(<Promo />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  const offer = within(screen.getByRole("article", { name: coffee }));
  const addToCart = offer.getByRole("button", { name: "Adicionar " + coffee + " ao carrinho" });
  expect(addToCart).toHaveTextContent("Adicionar ao carrinho");
  fireEvent.click(addToCart);
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByRole("combobox", { name: "Opção" }), {
    target: { value: "6e2e0fa6-12cd-4c8e-af9a-21d2a9784288" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Adicionar ao carrinho" }));
  expect(dialog.getByRole("status")).toHaveTextContent(message);
  expect(dialog.getByRole("link", { name: "Ver carrinho" })).toHaveAttribute("href", "/carrinho");

  rerender(<ShoppingCartPage />);
  const store = within(screen.getByRole("region", { name: "Itens de Café da Esquina" }));
  expect(store.getByText(coffee)).toBeVisible();
  expect(store.getByLabelText("Quantidade atual")).toHaveTextContent("3");
});

it("seleciona por loja, recalcula o subtotal e revisa apenas os itens marcados", () => {
  renderCart();
  const summary = within(screen.getByLabelText("Resumo do carrinho"));
  expect(summary.getByRole("button", { name: "Continuar (0)" })).toBeDisabled();
  expect(screen.getByRole("region", { name: "Itens de Café da Esquina" })).toBeVisible();
  expect(screen.getByRole("region", { name: "Itens de Casa de Barro" })).toBeVisible();

  fireEvent.click(
    screen.getByRole("checkbox", { name: "Selecionar todos os itens de Café da Esquina" }),
  );
  expect(summary.getByText(/R\$\s*65,80/)).toBeVisible();
  expect(summary.getByRole("checkbox", { name: "Selecionar tudo" })).toHaveAttribute(
    "aria-checked",
    "mixed",
  );
  fireEvent.click(screen.getByRole("button", { name: "Aumentar quantidade de " + coffee }));
  expect(summary.getByText(/R\$\s*98,70/)).toBeVisible();

  fireEvent.click(summary.getByRole("checkbox", { name: "Selecionar tudo" }));
  expect(summary.getByText(/R\$\s*167,70/)).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar " + ceramics }));
  fireEvent.click(summary.getByRole("button", { name: "Continuar (3)" }));

  const review = within(
    screen.getByRole("list", { name: "Itens selecionados de Café da Esquina" }),
  );
  expect(screen.getByRole("heading", { name: "Comprar" })).toBeVisible();
  expect(review.getByText(coffee)).toBeVisible();
  expect(review.getByText("Em grãos")).toBeVisible();
  expect(review.getByText("3 un.")).toBeVisible();
  expect(review.queryByText(ceramics)).toBeNull();
  expect(review.queryByRole("spinbutton", { name: "Quantidade" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Voltar ao carrinho" }));
  expect(screen.getByRole("button", { name: "Continuar (3)" })).toBeEnabled();
});

it("limpa itens indisponíveis e remove produtos pela edição da loja", () => {
  renderCart();
  const missing = within(screen.getByRole("region", { name: "Produtos indisponíveis" }));
  fireEvent.click(missing.getByRole("button", { name: "Limpar" }));
  expect(screen.queryByRole("region", { name: "Produtos indisponíveis" })).toBeNull();
  const coffeeStore = within(screen.getByRole("region", { name: "Itens de Café da Esquina" }));
  fireEvent.click(coffeeStore.getByRole("button", { name: "Editar itens de Café da Esquina" }));
  fireEvent.click(coffeeStore.getByRole("button", { name: "Remover " + coffee }));
  expect(screen.queryByRole("region", { name: "Itens de Café da Esquina" })).toBeNull();
  expect(JSON.parse(localStorage.getItem(cartKey) ?? "[]")).toEqual([
    { productId: "xicara-2", variantId: null, quantity: 1 },
  ]);
});

it("registra em uma confirmação de teste o frete, os cupons, os pontos e o recado por loja", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ erro: true })),
  );
  renderCart();
  fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar tudo" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar (3)" }));
  const coffeeGroup = within(screen.getByRole("region", { name: "Compra em Café da Esquina" }));
  fireEvent.change(coffeeGroup.getByLabelText("Entrega ou retirada · Café da Esquina"), {
    target: { value: "delivery" },
  });
  await fillDeliveryAddress();
  const pickup = within(screen.getByRole("group", { name: "Retirada em Casa de Barro" }));
  fireEvent.change(pickup.getByLabelText("Quem vai retirar"), { target: { value: "Pessoa Exemplo" } });
  fireEvent.change(pickup.getByLabelText("Data de retirada"), { target: { value: futurePickupDate } });
  fireEvent.change(pickup.getByLabelText("Horário de retirada"), { target: { value: "14:30" } });
  fireEvent.change(coffeeGroup.getByLabelText("Mensagem para Café da Esquina"), {
    target: { value: "Deixar na portaria" },
  });
  fireEvent.change(coffeeGroup.getByLabelText("Cupom de Café da Esquina"), {
    target: { value: "FRETEDEMO" },
  });
  fireEvent.click(coffeeGroup.getByRole("button", { name: "Aplicar" }));
  const discounts = within(screen.getByRole("region", { name: "Descontos" }));
  fireEvent.change(discounts.getByLabelText("Cupom StorePromo"), { target: { value: "DEMO5" } });
  fireEvent.click(discounts.getByRole("button", { name: "Aplicar" }));
  fireEvent.click(discounts.getByRole("checkbox", { name: /Usar pontos de teste/ }));
  fireEvent.click(screen.getByRole("radio", { name: "Cartão de teste" }));

  const amount = within(screen.getByRole("region", { name: "Detalhes do pagamento" }));
  expect(amount.getByText(/R\$\s*9,90/)).toBeVisible();
  expect(amount.getByText(/R\$\s*14,90/)).toBeVisible();
  expect(amount.getByText(/R\$\s*124,80/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Fazer pedido de teste" }));
  expect(await screen.findByRole("heading", { name: "Pedido de teste registrado" })).toBeVisible();

  const orders = JSON.parse(sessionStorage.getItem("storepromo:demo-orders") ?? "[]");
  expect(orders).toHaveLength(2);
  expect(orders[0]).toMatchObject({
    shop: "Café da Esquina",
    note: "Deixar na portaria",
    fulfillmentMethod: "delivery",
    method: "Cartão",
    shipping: 990,
    couponDiscount: 1490,
    pointsUsed: 500,
    total: 5580,
    quantity: 2,
    address: { city: "Rio de Janeiro", street: "Rua de Teste" },
  });
  expect(orders[1]).toMatchObject({ shop: "Casa de Barro", total: 6900 });
  expect(JSON.parse(localStorage.getItem(cartKey) ?? "[]")).toEqual([
    { productId: "removed-example", variantId: null, quantity: 1 },
  ]);
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining("viacep.com.br"), expect.anything());
  expect(vi.mocked(fetch).mock.calls.every(([url]) => String(url).includes("viacep.com.br"))).toBe(
    true,
  );
});

async function fillDeliveryAddress() {
  await screen.findByRole("textbox", { name: "Nome completo" });

  for (const [label, value] of [
    ["Nome completo", "Pessoa Exemplo"],
    ["CEP", "22010001"],
    ["Rua ou avenida", "Rua de Teste"],
    ["Número", "27"],
    ["Bairro", "Centro"],
    ["Cidade", "Rio de Janeiro"],
    ["Estado (UF)", "RJ"],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
  }
}

it("separa entrega e retirada na mesma loja e valida quem vai retirar e o horário", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ erro: true })));
  const saved = vi.fn();
  const client = new QueryClient();
  function CheckoutFixture() {
    const catalog = getDemoCatalog(useDemoStores());
    const store = catalog.stores.find(({ id }) => id === "cafe")!;
    const coffeeProduct = catalog.products.find(({ id }) => id === "cafe-250")!;
    const filters = { ...coffeeProduct, id: "filtros", name: "Filtros de papel", variants: [] };
    return (
      <CartCheckout
        rows={[
          { line: { productId: coffeeProduct.id, variantId: null, quantity: 1 }, product: coffeeProduct, store, price: 3290 },
          { line: { productId: filters.id, variantId: null, quantity: 1 }, product: filters, store, price: 1000 },
        ]}
        onBack={vi.fn()}
        onDemoSaved={saved}
      />
    );
  }

  const view = render(<CheckoutFixture />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  fireEvent.change(screen.getByLabelText(coffee), { target: { value: "delivery" } });
  expect(screen.getByLabelText("Filtros de papel")).toHaveValue("pickup");
  await fillDeliveryAddress();
  const pickup = within(screen.getByRole("group", { name: "Retirada em Café da Esquina" }));
  for (const field of ["Quem vai retirar", "Data de retirada", "Horário de retirada"]) {
    expect(pickup.getByLabelText(field)).toBeRequired();
  }
  const submit = screen.getByRole("button", { name: "Fazer pedido de teste" });
  fireEvent.submit(submit.closest("form")!);
  expect(saved).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Informe quem vai retirar");
  fireEvent.change(pickup.getByLabelText("Quem vai retirar"), { target: { value: "Ana Exemplo" } });
  fireEvent.change(pickup.getByLabelText("Horário de retirada"), { target: { value: "14:30" } });
  fireEvent.change(pickup.getByLabelText("Data de retirada"), { target: { value: "2000-01-01" } });
  fireEvent.submit(submit.closest("form")!);
  expect(saved).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Escolha uma data e um horário futuros");
  fireEvent.change(pickup.getByLabelText("Data de retirada"), { target: { value: futurePickupDate } });

  fireEvent.click(submit);
  expect(saved).toHaveBeenCalledOnce();
  expect(readDemoOrders()).toMatchObject([
    {
      shipping: 990,
      total: 5280,
      address: { city: "Rio de Janeiro" },
      pickup: { name: "Ana Exemplo", date: futurePickupDate, time: "14:30" },
      items: [
        { name: coffee, fulfillmentMethod: "delivery" },
        { name: "Filtros de papel", fulfillmentMethod: "pickup" },
      ],
    },
  ]);
  view.rerender(<DemoCheckoutOrders />);
  expect(await screen.findByText(/Filtros de papel · 1 un. · Retirada/)).toBeVisible();
  expect(screen.getByText(/Quem vai retirar: Ana Exemplo/)).toBeVisible();
});


