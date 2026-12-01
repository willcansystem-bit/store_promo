import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const url = import.meta.env["VITE_SUPABASE_URL"]?.trim();
const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim();

function isPublicKey(value: string) {
  if (value.startsWith("sb_publishable_")) return true;
  const payload = value.split(".")[1];
  if (!payload) return false;
  try {
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).role === "anon";
  } catch {
    return false;
  }
}

function isIndependentUrl(value: string) {
  try {
    const { hostname, protocol, username, password } = new URL(value);
    return (
      !username &&
      !password &&
      (protocol === "https:" ||
        (protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname))) &&
      hostname !== "lovable.cloud" &&
      !hostname.endsWith(".lovable.cloud")
    );
  } catch {
    return false;
  }
}

export const supabaseConfigured = Boolean(url && key && isIndependentUrl(url) && isPublicKey(key));

let client: ReturnType<typeof createClient<Database>> | undefined;

export const supabase = new Proxy({} as ReturnType<typeof createClient<Database>>, {
  get(_, property) {
    if (!url || !key || !supabaseConfigured) {
      throw new Error("Configure o projeto Supabase e a chave pública do Giro+.");
    }
    client ??= createClient<Database>(url, key, { auth: { flowType: "pkce" } });
    const value: unknown = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
