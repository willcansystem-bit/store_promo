import { createContext, useContext, useSyncExternalStore } from "react";
import { z } from "zod";
import { demo } from "./storepromo";
import { demoBuyerId } from "./storepromo-buyer";

export const MarketViewer = createContext<string | null | undefined>(undefined);

export function useMarketViewer() {
  const viewer = useContext(MarketViewer);
  return viewer === undefined ? (demo ? demoBuyerId : null) : viewer;
}

const lineSchema = z.object({
  productId: z.string(),
  variantId: z.string().nullable(),
  quantity: z.number().int().min(1).max(20),
});
export type CartLine = z.infer<typeof lineSchema>;

export function cartLineKey(line: CartLine) {
  return JSON.stringify([line.productId, line.variantId]);
}

const changedEvent = "storepromo:cart-changed";
const tabCartPrefix = "storepromo:tab-cart:";
const memory = new Map<string, string>();
const empty = "[]";

function read(key: string) {
  if (memory.has(key)) return memory.get(key) ?? empty;
  try {
    const tabCart = sessionStorage.getItem(tabCartPrefix + key);
    if (tabCart !== null) return tabCart;
  } catch {
    // Local storage may still be available.
  }
  try {
    return localStorage.getItem(key) ?? empty;
  } catch {
    return empty;
  }
}

function decode(raw: string) {
  try {
    const result = lineSchema.array().safeParse(JSON.parse(raw));
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changedEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changedEvent, listener);
  };
}

export function useStoreCart() {
  const viewer = useMarketViewer();
  const key = viewer ? "storepromo:cart:" + viewer : null;
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? read(key) : empty),
    () => undefined,
  );
  const lines = decode(raw ?? empty);

  function update(change: (current: CartLine[]) => CartLine[] | null) {
    if (!key) return false;
    const updated = change(decode(read(key)));
    if (!updated) return false;
    const next = JSON.stringify(updated);
    let savedTo: "browser" | "tab" | "memory";
    try {
      localStorage.setItem(key, next);
      savedTo = "browser";
    } catch {
      try {
        sessionStorage.setItem(tabCartPrefix + key, next);
        savedTo = "tab";
      } catch {
        savedTo = "memory";
      }
    }
    if (savedTo === "browser") {
      try {
        sessionStorage.removeItem(tabCartPrefix + key);
      } catch {
        // The tab storage may be disabled.
      }
    }
    if (savedTo === "memory") memory.set(key, next);
    else memory.delete(key);
    window.dispatchEvent(new Event(changedEvent));
    return savedTo;
  }

  return {
    ready: raw !== undefined,
    lines,
    add(line: CartLine, max: number) {
      return update((current) => {
        const existing = current.find(
          (item) => item.productId === line.productId && item.variantId === line.variantId,
        );
        const quantity = Math.min(max, (existing?.quantity ?? 0) + line.quantity);
        return existing
          ? current.map((item) => (item === existing ? { ...item, quantity } : item))
          : [...current, { ...line, quantity }];
      });
    },
    change(previous: CartLine, line: CartLine, max: number) {
      return update((current) => {
        const before = cartLineKey(previous);
        const after = cartLineKey(line);
        const original = current.find((item) => cartLineKey(item) === before);
        if (!original || original.quantity !== previous.quantity) return null;
        const other =
          before === after ? undefined : current.find((item) => cartLineKey(item) === after);
        const quantity = line.quantity + (other?.quantity ?? 0);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(20, max))
          return null;
        return current
          .filter((item) => item !== other)
          .map((item) => (item === original ? { ...line, quantity } : item));
      }) !== false;
    },
    removeMany(lines: CartLine[]) {
      const keys = new Set(lines.map(cartLineKey));
      update((current) => current.filter((item) => !keys.has(cartLineKey(item))));
    },
  };
}
