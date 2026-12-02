import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SendOccurrence } from "@/components/giro/SendOccurrence";
import { submitOccurrence } from "@/lib/occurrences";

vi.mock("@/lib/api", () => ({
  fetchChannels: async () => [{ id: "canal-1", name: "Trânsito" }],
}));

vi.mock("@/lib/occurrences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/occurrences")>()),
  submitOccurrence: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("valida a mídia e envia o relato para o canal selecionado", async () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <SendOccurrence />
    </QueryClientProvider>,
  );

  await screen.findByRole("option", { name: "Trânsito" });
  fireEvent.change(screen.getByLabelText("Canal que vai receber"), {
    target: { value: "canal-1" },
  });
  fireEvent.change(screen.getByLabelText("Título"), { target: { value: " Rua interditada " } });
  fireEvent.change(screen.getByLabelText("Matéria"), { target: { value: " Trânsito parado " } });

  const upload = screen.getByLabelText("Foto ou vídeo");
  const button = screen.getByRole("button", { name: "Enviar para avaliação" });
  const invalid = new File(["texto"], "rua.txt", { type: "text/plain" });
  fireEvent.change(upload, { target: { files: [invalid] } });
  fireEvent.submit(button.closest("form")!);
  expect(screen.getByRole("alert")).toHaveTextContent("Anexe uma foto");
  expect(submitOccurrence).not.toHaveBeenCalled();

  const video = new File(["example"], "rua.mp4", { type: "video/mp4" });
  fireEvent.change(upload, { target: { files: [video] } });
  fireEvent.submit(button.closest("form")!);
  expect(await screen.findByRole("status")).toHaveTextContent("Ocorrência enviada para avaliação");
  expect(submitOccurrence).toHaveBeenCalledWith(
    expect.any(String),
    "canal-1",
    "Rua interditada",
    "Trânsito parado",
    video,
  );
});
