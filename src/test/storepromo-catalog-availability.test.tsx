import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Marketplace, StoreDirectory } from "@/components/storepromo/Marketplace";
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
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}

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
