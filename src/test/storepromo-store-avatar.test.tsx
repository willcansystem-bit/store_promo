import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { StoreProfilePhoto } from "@/components/storepromo/StoreProfilePhoto";
import type { Registration } from "@/lib/storepromo";

const mock = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
  eqStore: vi.fn(),
  eqPhoto: vi.fn(),
  isPhoto: vi.fn(),
  select: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("@/lib/storepromo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storepromo")>()),
  storepromoClient: () => ({
    from: () => ({ update: mock.update }),
    storage: { from: () => ({
      upload: mock.upload,
      remove: mock.remove,
      getPublicUrl: (path: string) => ({ data: { publicUrl: "https://example.test/" + path } }),
    }) },
  }),
}));

const store: Registration = {
  id: "store-one", slug: "cafe", name: "Café", status: "approved",
  neighborhood: "Centro", description: "Loja local", pickup: true, delivery: false,
  avatar_path: "store-one/previous.png", avatar_url: "https://example.test/previous.png",
};

beforeEach(() => {
  vi.resetAllMocks();
  mock.upload.mockResolvedValue({ error: null });
  mock.remove.mockResolvedValue({ error: null });
  mock.update.mockReturnValue({ eq: mock.eqStore });
  mock.eqStore.mockReturnValue({ eq: mock.eqPhoto, is: mock.isPhoto });
  mock.eqPhoto.mockReturnValue({ select: mock.select });
  mock.isPhoto.mockReturnValue({ select: mock.select });
  mock.select.mockReturnValue({ maybeSingle: mock.maybeSingle });
});

function submit(file: File, previous: Registration = store) {
  const saved = vi.fn();
  const stale = vi.fn();
  render(<StoreProfilePhoto store={previous} onSaved={saved} onStale={stale} />);
  fireEvent.change(screen.getByLabelText(/Foto do perfil da loja/), { target: { files: [file] } });
  fireEvent.submit(screen.getByRole("button", { name: "Salvar foto" }).closest("form")!);
  return { saved, stale };
}

it("carrega a nova imagem e remove a antiga após confirmar a troca", async () => {
  const file = new File(["nova foto"], "foto.png", { type: "image/png" });
  mock.maybeSingle.mockResolvedValue({ data: { avatar_path: "new" }, error: null });
  const result = submit(file);
  expect(await screen.findByText("Foto do perfil atualizada.")).toBeVisible();
  const path = mock.upload.mock.calls[0]![0];
  expect(path).toMatch(/^store-one\/[0-9a-f-]+\.png$/);
  expect(mock.upload).toHaveBeenCalledWith(path, file, { contentType: "image/png" });
  expect(mock.update).toHaveBeenCalledWith({ avatar_path: path });
  expect(mock.eqStore).toHaveBeenCalledWith("id", store.id);
  expect(mock.eqPhoto).toHaveBeenCalledWith("avatar_path", store.avatar_path);
  expect(mock.remove).toHaveBeenCalledWith([store.avatar_path]);
  expect(result.saved).toHaveBeenCalledWith(path, "https://example.test/" + path);
});

it("rejeita imagens de formato inválido sem fazer upload", async () => {
  const result = submit(new File(["foto"], "foto.svg", { type: "image/svg+xml" }));
  expect(await screen.findByText(/Selecione uma foto JPG/)).toBeVisible();
  expect(mock.upload).not.toHaveBeenCalled();
  expect(result.saved).not.toHaveBeenCalled();
});

it("preserva a foto de outra sessão quando a comparação da foto anterior falha", async () => {
  mock.maybeSingle.mockResolvedValue({ data: null, error: null });
  const result = submit(new File(["foto"], "foto.webp", { type: "image/webp" }), {
    ...store, avatar_path: null, avatar_url: null,
  });
  expect(await screen.findByText(/A foto mudou em outra sessão/)).toBeVisible();
  expect(mock.isPhoto).toHaveBeenCalledWith("avatar_path", null);
  expect(mock.remove).toHaveBeenCalledWith([mock.upload.mock.calls[0]![0]]);
  expect(result.stale).toHaveBeenCalledOnce();
  expect(result.saved).not.toHaveBeenCalled();
});
