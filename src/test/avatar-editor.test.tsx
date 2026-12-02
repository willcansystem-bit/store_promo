import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AvatarEditor } from "@/components/giro/AvatarEditor";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("abre o seletor de foto, mostra o recorte e salva a imagem preparada", async () => {
  const image = { width: 800, height: 600, close: vi.fn() };
  const cropped = new Blob(["foto"], { type: "image/png" });
  const onSave = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(image));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    clearRect: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) =>
    callback(cropped),
  );

  render(<AvatarEditor busy={false} hasPhoto onSave={onSave} />);
  const fileInput = screen.getByLabelText("Escolher arquivo da foto de perfil");
  const open = vi.spyOn(fileInput, "click");
  fireEvent.click(screen.getByRole("button", { name: "Trocar foto" }));
  expect(open).toHaveBeenCalled();

  fireEvent.change(fileInput, {
    target: { files: [new File(["foto"], "perfil.png", { type: "image/png" })] },
  });
  expect(await screen.findByLabelText("Prévia do recorte da foto")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Salvar foto" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(cropped));
  await waitFor(() =>
    expect(screen.queryByLabelText("Prévia do recorte da foto")).not.toBeInTheDocument(),
  );
});
