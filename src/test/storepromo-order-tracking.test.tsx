import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { BuyerCheckoutOrders } from "@/components/storepromo/Checkout";

const auth = vi.hoisted(() => ({
  notifications: { update: undefined as (() => void) | undefined },
  removeChannel: vi.fn(),
}));

vi.mock("@/lib/storepromo", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/storepromo")>();
  const channel = {
    on: vi.fn((_type: string, _filter: unknown, update: () => void) => {
      auth.notifications.update = update;
      return channel;
    }),
    subscribe: () => channel,
  };
  return {
    ...original,
    demo: false,
    storepromoClient: () => ({
      auth: {
        getSession: async () => ({ data: { session: { access_token: "test" } }, error: null }),
      },
      channel: () => channel,
      removeChannel: auth.removeChannel,
    }),
  };
});

vi.mock("@/lib/storepromo-checkout", () => ({
  checkoutEndpoint: "/api/storepromo/checkout",
  checkoutAccessToken: async () => "test",
  useCheckoutStore: () => "store-test",
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  auth.notifications.update = undefined;
});

it("refaz a consulta do comprador quando o status do pedido muda", async () => {
  let stage = "preparing";
  const fetchOrders = vi.fn(async () =>
    Response.json({
      orders: [
        {
          id: "order-test",
          item_name: "Café",
          store_name: "Loja",
          quantity: 2,
          total_cents: 3800,
          status: "paid",
          checkout_url: null,
          fulfillment_method: "delivery",
          fulfillment_status: stage,
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetchOrders);
  const client = new QueryClient();
  const result = render(
    <QueryClientProvider client={client}>
      <BuyerCheckoutOrders buyerId="buyer-test" />
    </QueryClientProvider>,
  );

  expect(await screen.findByText("Preparando")).toHaveAttribute("aria-current", "step");
  await waitFor(() => expect(auth.notifications.update).toBeDefined());
  stage = "shipped";
  act(() => {
    auth.notifications.update?.();
  });
  await waitFor(() =>
    expect(screen.getByText("A caminho")).toHaveAttribute("aria-current", "step"),
  );
  expect(fetchOrders).toHaveBeenCalledTimes(2);
  result.unmount();
  expect(auth.removeChannel).toHaveBeenCalled();
  client.clear();
});
