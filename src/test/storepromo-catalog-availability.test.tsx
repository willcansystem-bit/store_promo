import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ForYou, Marketplace, StoreDirectory } from "@/components/storepromo/Marketplace";
import { readCatalog } from "@/lib/storepromo";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/lojas">{children}</a>,
}));

vi.mock("@/lib/storepromo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storepromo")>()),
  demo: false,
  readCatalog: vi.fn(),
}));

const read = vi.mocked(readCatalog);

beforeEach(() => {
  read.mockReset();
});

afterEach(() => {
  window.sessionStorage.removeItem("storepromo:jarvis-category");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("mostra as indicações do Jarvis apenas no For You e usa a categoria explorada no Início", async () => {
  const store = { id: "pilot", slug: "cafe", name: "Café", description: "Loja local",
    neighborhood: "Centro", pickup: true, delivery: false };
  const product = { id: "coffee", store_id: "pilot", name: "Café moído", description: "250 g",
    price_cents: 1990, sale_price_cents: 1000, image_url: null, stock: 2, category: "gastronomia" as const };
  read.mockResolvedValue({ stores: [store], products: [
    product,
    { ...product, id: "cup", name: "Xícara", category: "casa", sale_price_cents: null },
    { ...product, id: "sold", name: "Café esgotado", stock: 0 },
  ] });
  const page = open(<Marketplace />);
  await screen.findByRole("heading", { name: "Café moído" });
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(screen.queryByText(/Jarvis/)).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Casa e presentes" }));
  expect(screen.getByRole("heading", { name: "Xícara" })).toBeVisible();
  expect(screen.queryByText(/Jarvis/)).toBeNull();
  page.unmount();
  open(<ForYou />);
  const reel = screen.getByRole("main", { name: "For You" });
  expect(await within(reel).findByText(/Você explorou Casa e presentes/)).toBeVisible();
  expect(within(reel).getAllByRole("article")[0]).toHaveAccessibleName("Xícara");
  fireEvent.click(screen.getByRole("button", { name: "Limpar preferência do Jarvis" }));
  expect(within(reel).getAllByRole("article")[0]).toHaveAccessibleName("Café moído");
  expect(within(reel).getAllByRole("article")).toHaveLength(3);
});

function open(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}

it("mantém somente as vinte publicações mais recentes e atualiza o Início automaticamente", async () => {
  vi.useFakeTimers();
  const store = {
    id: "pilot", slug: "cafe", name: "Café", description: "Loja local",
    neighborhood: "Centro", pickup: true, delivery: false,
  };
  const products = Array.from({ length: 21 }, (_, index) => ({
    id: `item-${index}`, store_id: "pilot", name: `Produto ${index}`, description: "250 g",
    price_cents: 1990, image_url: null, stock: index === 20 ? 0 : 2,
    published_at: new Date(Date.UTC(2026, 10, index + 1)).toISOString(),
  }));
  read.mockResolvedValueOnce({ stores: [store], products }).mockResolvedValue({
    stores: [store], products: [...products, {
      ...products[0]!, id: "new", name: "Nova publicação", published_at: "2026-12-08T12:00:00Z",
    }],
  });
  open(<Marketplace />);
  await act(async () => { await vi.advanceTimersByTimeAsync(10); });
  const cards = () => screen.getAllByRole("article");
  expect(cards()).toHaveLength(20);
  expect(cards()[0]).toHaveTextContent("Produto 20");
  expect(cards()[0]).toHaveTextContent("Sem estoque");
  expect(screen.queryByRole("heading", { name: "Produto 0" })).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(30_010); });
  expect(cards()).toHaveLength(20);
  expect(cards()[0]).toHaveTextContent("Nova publicação");
  expect(screen.queryByRole("heading", { name: "Produto 1" })).toBeNull();
  expect(read).toHaveBeenCalledTimes(2);
});

it("mostra todos os produtos no For You, um por cartão, com preços e disponibilidade", async () => {
  vi.setSystemTime(new Date("2026-12-08T15:00:00Z"));
  const store = {
    id: "cafe", slug: "cafe", name: "Café da Praça", description: "Loja local",
    neighborhood: "Centro", pickup: true, delivery: false,
  };
  const product = {
    id: "coffee", store_id: "cafe", name: "Café moído", description: "250 g",
    price_cents: 1990, sale_price_cents: 1000, image_url: null, stock: 2,
  };
  read.mockResolvedValue({
    stores: [store, { ...store, id: "bakery", slug: "padaria", name: "Padaria" }],
    products: [
      product,
      { ...product, id: "bread", store_id: "bakery", name: "Pão de hoje", sale_price_cents: null, promotion_date: "2026-12-08" },
      { ...product, id: "sold", name: "Café esgotado", stock: 0 },
      { ...product, id: "regular", name: "Preço normal", sale_price_cents: null },
      { ...product, id: "expired", name: "Promoção antiga", sale_price_cents: null, promotion_date: "2026-12-07" },
    ],
  });
  open(<ForYou />);
  expect(within(screen.getByRole("navigation", { name: "Navegação inferior" }))
    .getByRole("link", { name: "For You" })).toBeVisible();
  const reel = screen.getByRole("main", { name: "For You" });
  const coffee = await within(reel).findByRole("article", { name: "Café moído" });
  expect(within(coffee).getByRole("link", { name: "Café da Praça" })).toBeVisible();
  expect(within(coffee).getByRole("link", { name: "Comprar agora" })).toBeVisible();
  expect(coffee).toHaveTextContent(/R\$\s*10,00/);
  expect(within(reel).getByRole("article", { name: "Pão de hoje" })).toHaveTextContent("Promoção do dia");
  expect(within(reel).getByRole("article", { name: "Café esgotado" })).toHaveTextContent("Sem estoque");
  expect(within(reel).getByRole("article", { name: "Promoção antiga" })).not.toHaveTextContent("Promoção do dia");
  expect(within(reel).getAllByRole("article")).toHaveLength(5);

  const like = within(coffee).getByRole("button", { name: "Curtir" });
  fireEvent.click(like);
  expect(like).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(within(coffee).getByRole("button", { name: "Comentários" }));
  const comments = await screen.findByRole("dialog", { name: "Comentários" });
  fireEvent.change(within(comments).getByLabelText("Seu comentário"), { target: { value: "Gostei deste café" } });
  fireEvent.click(within(comments).getByRole("button", { name: "Enviar comentário" }));
  expect(within(comments).getByText("Gostei deste café")).toBeVisible();
  expect(JSON.parse(localStorage.getItem("storepromo:reel:coffee") ?? "{}"))
    .toEqual({ liked: true, comments: ["Gostei deste café"] });
  localStorage.removeItem("storepromo:reel:coffee");
  fireEvent.click(within(comments).getByRole("button", { name: "Close" }));
  fireEvent.click(within(coffee).getByRole("button", { name: "Compartilhar" }));
  expect(await screen.findByRole("textbox", { name: "Link do produto" }))
    .toHaveValue(new URL("/lojas/cafe#produto-coffee", window.location.origin).href);
});

it("shows labelled examples locally until the Supabase catalog responds", async () => {
  read.mockRejectedValueOnce({ code: "PGRST205" }).mockResolvedValue({ stores: [], products: [] });
  open(<Marketplace />);

  expect(await screen.findByText(/Catálogo demonstrativo/)).toBeVisible();
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(read).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Tentar catálogo conectado" }));
  expect(await screen.findByText("Nenhum produto publicado por enquanto.")).toBeVisible();
  expect(screen.queryByText(/Catálogo demonstrativo/)).toBeNull();
});

it("shows only approved example stores in the directory", async () => {
  read.mockRejectedValue({ code: "PGRST205" });
  open(<StoreDirectory />);

  expect(await screen.findByText(/Catálogo demonstrativo/)).toBeVisible();
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(screen.queryByRole("link", { name: "Bazar Ipê" })).toBeNull();
});

it.each([true, false])("abre o produto anunciado e verifica se o pagamento está habilitado (%s)", async (enabled) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ storeId: enabled ? "pilot" : null })));
  read.mockResolvedValue({
    stores: [{
      id: "pilot", slug: "cafe", name: "Café", description: "Loja local",
      neighborhood: "Centro", pickup: true, delivery: false,
    }],
    products: [
      {
        id: "available", store_id: "pilot", name: "Café moído", description: "250 g",
        price_cents: 1990, image_url: null, stock: 2,
      },
      {
        id: "sold-out", store_id: "pilot", name: "Café em grãos", description: "500 g",
        price_cents: 3990, image_url: null, stock: 0,
      },
      {
        id: "on-demand", store_id: "pilot", name: "Café preparado na hora", description: "Xícara",
        price_cents: 950, image_url: null, stock: 0, made_to_order: true,
      },
    ],
  });
  open(<Marketplace storeSlug="cafe" targetProduct="produto-available" />);
  const button = await screen.findByRole("button", { name: "Comprar agora" });
  await waitFor(() => expect(button.closest("article")).toHaveFocus());
  expect(screen.getAllByRole("button", { name: "Comprar agora" })).toHaveLength(1);
  if (enabled) {
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Continuar no Mercado Pago" })).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("spinbutton", { name: "Quantidade" })).toHaveValue(1);
    expect(screen.getByRole("button", { name: "Continuar no Mercado Pago" })).toBeVisible();
  } else {
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Pagamento online indisponível nesta loja.");
  }
  const onDemand = screen.getByRole("heading", { name: "Café preparado na hora" }).closest("article");
  expect(onDemand).toHaveTextContent("Feito sob pedido");
  expect(onDemand).not.toHaveTextContent("Sem estoque");
  expect(onDemand).not.toHaveTextContent("Comprar agora");
});

it("exibe na foto apenas o selo da data da promoção em São Paulo", async () => {
  vi.setSystemTime(new Date("2026-12-09T01:30:00Z"));
  const product = {
    id: "today", store_id: "pilot", name: "Café do dia", description: "Xícara",
    price_cents: 950, image_url: "/cafe.webp", stock: 1, promotion_date: "2026-12-08",
  };
  read.mockResolvedValue({
    stores: [{
      id: "pilot", slug: "cafe", name: "Café", description: "Loja local",
      neighborhood: "Centro", pickup: true, delivery: false,
    }],
    products: [
      { ...product, promotion_label: "Especial da casa" },
      { ...product, id: "default", name: "Cappuccino" },
      { ...product, id: "next", name: "Café de amanhã",
        promotion_date: "2026-12-09", promotion_label: "Especial de amanhã" },
    ],
  });
  open(<Marketplace />);
  expect((await screen.findByText("Especial da casa")).closest(".sp-card-image")).toBeTruthy();
  expect(screen.getByText("Promoção do dia").closest(".sp-card-image")).toBeTruthy();
  expect(screen.queryByText("Especial de amanhã")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Só ofertas" }));
  expect(screen.queryByRole("heading", { name: "Café de amanhã" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Café do dia" })).toBeVisible();
});

it("keeps examples hidden for other failures", async () => {
  read.mockRejectedValue(new Error("Network unavailable"));
  open(<Marketplace />);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Não foi possível carregar o catálogo.",
  );
  expect(screen.queryByText(/Catálogo demonstrativo/)).toBeNull();
  expect(screen.queryAllByRole("article")).toHaveLength(0);
});
