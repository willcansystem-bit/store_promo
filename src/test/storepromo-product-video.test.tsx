import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProductVideo } from "@/components/storepromo/ProductVideo";

const storage = vi.hoisted(() => ({
  from: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock("@/lib/storepromo", () => ({
  productVideoBucket: "storepromo-product-videos",
  storepromoClient: () => ({ storage: { from: storage.from } }),
}));

it("solicita o vídeo somente depois que o comprador escolhe assistir", async () => {
  storage.from.mockReturnValue({ createSignedUrl: storage.createSignedUrl });
  storage.createSignedUrl.mockResolvedValue({
    data: { signedUrl: "https://example.test/clip.mp4" },
    error: null,
  });
  const { container } = render(<ProductVideo path="loja/produto.mp4" />);

  expect(container.querySelector("video")).toBeNull();
  expect(storage.createSignedUrl).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Assistir vídeo" }));
  const video = await screen.findByLabelText("Vídeo do produto");
  expect(storage.from).toHaveBeenCalledWith("storepromo-product-videos");
  expect(storage.createSignedUrl).toHaveBeenCalledWith("loja/produto.mp4", 300);
  expect(video).toHaveAttribute("src", "https://example.test/clip.mp4");
  expect(video).toHaveAttribute("preload", "none");
});
