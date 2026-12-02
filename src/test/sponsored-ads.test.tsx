import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SponsoredAds } from "@/components/giro/SponsoredAds";
import {
  activeAds,
  AD_IDLE_MS,
  adVideoMetadataError,
  chooseAd,
  formatAdSchedule,
  maskAdSchedule,
  parseAdSchedule,
  playbackOnDay,
  type ActiveAd,
} from "@/lib/ads";

vi.mock("@/lib/ads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ads")>()),
  activeAds: vi.fn(),
  adVideoUrl: (path: string) => Promise.resolve("https://example.test/" + path),
}));

const first: ActiveAd = {
  id: "a",
  sponsor: "Loja A",
  media_path: "a.mp4",
  duration_seconds: 30,
  daily_limit: 1,
  remaining_seconds: 3600,
};
const second: ActiveAd = {
  ...first,
  id: "b",
  sponsor: "Loja B",
  media_path: "b.mp4",
  duration_seconds: 60,
};

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("aceita vídeos curtos e rejeita vídeos com mais de 90 segundos", () => {
  expect(adVideoMetadataError(1080, 1920, 12)).toBeNull();
  expect(adVideoMetadataError(1080, 1920, 90)).toBeNull();
  expect(adVideoMetadataError(1080, 1920, 90.01)).toContain("90 segundos");
  expect(adVideoMetadataError(1920, 1080, 12)).toContain("9:16");
});

it("formata e interpreta o agendamento no padrão brasileiro de 24 horas", () => {
  const date = new Date(2026, 11, 2, 15, 56);
  expect(maskAdSchedule("021220261556")).toBe("02/12/2026 15:56");
  expect(formatAdSchedule(date)).toBe("02/12/2026 15:56");
  expect(parseAdSchedule("02/12/2026 15:56")).toEqual(date);
  expect(parseAdSchedule("31/02/2026 15:56")).toBeNull();
  expect(parseAdSchedule("02/12/2026 24:56")).toBeNull();
});

it("evita repetir o último anúncio e reinicia os limites no dia seguinte", () => {
  const previous = { day: "2026-12-02", last: "a", counts: { a: 1, b: 1 } };
  expect(chooseAd([first, second], previous)).toBeUndefined();
  expect(chooseAd([first, second], playbackOnDay(previous, "2026-12-03"))).toBe(second);
});

it("abre um anúncio, respeita a rolagem e exibe o próximo após dez minutos", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.mocked(activeAds).mockResolvedValue({ day: "2026-12-02", ads: [first, second] });
  render(<SponsoredAds enabled />);

  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByRole("dialog", { name: "Loja A" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Fechar anúncio" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await act(async () => vi.advanceTimersByTimeAsync(AD_IDLE_MS - 1));
  fireEvent.scroll(window);
  await act(async () => vi.advanceTimersByTimeAsync(AD_IDLE_MS - 1));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByRole("dialog", { name: "Loja B" })).toBeInTheDocument();
  await act(async () => vi.advanceTimersByTimeAsync(60_000));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("seleciona outro anúncio ao voltar do segundo plano sem esperar a inatividade", async () => {
  vi.useFakeTimers();
  let hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.mocked(activeAds).mockResolvedValue({ day: "2026-12-05", ads: [first, second] });
  render(<SponsoredAds enabled />);

  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByRole("dialog", { name: "Loja A" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Fechar anúncio" }));
  hidden = true;
  fireEvent(document, new Event("visibilitychange"));
  await act(async () => vi.advanceTimersByTimeAsync(10_000));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  hidden = false;
  fireEvent(document, new Event("visibilitychange"));
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByRole("dialog", { name: "Loja B" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Fechar anúncio" }));
  hidden = true;
  fireEvent(document, new Event("visibilitychange"));
  hidden = false;
  fireEvent(document, new Event("visibilitychange"));
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("fecha assim que o vídeo termina, mesmo antes do limite da tela", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.mocked(activeAds).mockResolvedValue({ day: "2026-12-04", ads: [first] });
  render(<SponsoredAds enabled />);
  await act(async () => vi.advanceTimersByTimeAsync(1));
  await act(async () => vi.advanceTimersByTimeAsync(12_000));
  fireEvent.ended(screen.getByLabelText("Vídeo patrocinado por Loja A"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
