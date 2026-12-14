import { serveCheckout } from "./handler.ts";

Deno.serve((request) => serveCheckout(request, (key) => Deno.env.get(key)));
