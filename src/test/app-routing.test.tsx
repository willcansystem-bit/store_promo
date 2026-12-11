import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";

const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

describe("Rotas do StorePromo", () => {
  it.each([
    ["/", "/"],
    ["/promo", "/promo"],
    ["/for-you", "/for-you"],
    ["/lojas/cafe-da-esquina", "/lojas/$slug"],
    ["/conta", "/conta"],
    ["/vender", "/vender"],
    ["/admin", "/admin"],
    ["/carrinho", "/carrinho"],
    ["/mensagens", "/mensagens"],
    ["/privacidade", "/privacidade"],
    ["/excluir-conta", "/excluir-conta"],
  ])("resolve %s no marketplace", (path, routeId) => {
    expect(router.matchRoutes(path).at(-1)?.routeId).toBe(routeId);
  });

  it.each(["/giro", "/canais", "/noticia/exemplo", "/ocorrencias", "/entrar"])(
    "não oferece mais a rota editorial %s",
    (path) => expect(router.matchRoutes(path).every(({ routeId }) => routeId === "__root__")).toBe(true),
  );
});
