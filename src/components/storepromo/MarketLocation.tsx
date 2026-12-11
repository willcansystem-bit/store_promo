import { useState, useSyncExternalStore } from "react";
import { MapPin, X } from "lucide-react";
import { normalizeCityName } from "@/lib/storepromo-address";
import type { Store } from "@/lib/storepromo";

const settingKey = "storepromo:browsing-city";
const updatedEvent = "storepromo:browsing-city-changed";
let currentSelection = "";

function readLocation() {
  try {
    return localStorage.getItem(settingKey) ?? currentSelection;
  } catch {
    return currentSelection;
  }
}

function saveLocation(value: string) {
  currentSelection = value;
  try {
    localStorage.setItem(settingKey, value);
  } catch {
    // Keep the selection for the current visit.
  }
  window.dispatchEvent(new Event(updatedEvent));
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(updatedEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(updatedEvent, listener);
  };
}

export function useMarketLocation() {
  return useSyncExternalStore(subscribe, readLocation, () => "");
}

export function marketCity(store: Store) {
  return store.city && store.state ? normalizeCityName(store.city) + "/" + store.state : "";
}

export function MarketLocation({
  stores,
  compact = false,
}: {
  stores: Store[];
  compact?: boolean;
}) {
  const selection = useMarketLocation();
  const [editing, setEditing] = useState(false);
  const cities = new Map<string, string>();
  for (const store of stores) {
    const key = marketCity(store);
    if (key) cities.set(key, store.city + " / " + store.state);
  }
  if (!cities.size) return null;
  const selected = cities.get(selection);
  const choose = editing || (!compact && !selected && !selection);
  return (
    <aside className="sp-location-notice" aria-label="Localização das ofertas">
      <MapPin size={18} aria-hidden="true" />
      {choose ? (
        <label>
          {compact ? "Cidade das ofertas" : "Escolha sua cidade para ver ofertas locais"}
          <select
            value={selected ? selection : ""}
            onChange={(event) => {
              saveLocation(event.currentTarget.value || "all");
              setEditing(false);
            }}
          >
            <option value="">Todas as cidades</option>
            {[...cities]
              .sort(([, left], [, right]) => left.localeCompare(right, "pt-BR"))
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <button
          className="sp-shop-link"
          type="button"
          aria-label={selected ? "Alterar localização: " + selected : "Escolher cidade"}
          onClick={() => setEditing(true)}
        >
          {compact
            ? (selected ?? "Escolher cidade")
            : (selected ?? "Todas as cidades") + " · Alterar localização"}
        </button>
      )}
      {choose && (
        <button
          className="sp-icon-button"
          type="button"
          aria-label="Fechar aviso de localização"
          onClick={() => {
            if (!selection) saveLocation("all");
            setEditing(false);
          }}
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
