import { fireEvent, render, screen } from "@testing-library/react";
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

afterEach(() => vi.unstubAllGlobals());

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

it("oferece pagamento na loja piloto quando há estoque para retirada", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ storeId: "pilot" })));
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
    ],
  });
  open(<Marketplace storeSlug="cafe" />);
  expect(await screen.findByText("Comprar com Pix ou cartão")).toBeVisible();
  expect(screen.getAllByText("Comprar com Pix ou cartão")).toHaveLength(1);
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
