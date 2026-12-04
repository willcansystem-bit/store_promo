import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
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

it("keeps examples hidden for other failures", async () => {
  read.mockRejectedValue(new Error("Network unavailable"));
  open(<Marketplace />);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Não foi possível carregar o catálogo.",
  );
  expect(screen.queryByText(/Catálogo demonstrativo/)).toBeNull();
  expect(screen.queryAllByRole("article")).toHaveLength(0);
});
