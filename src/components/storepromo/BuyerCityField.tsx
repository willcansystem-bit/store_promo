import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  loadBrazilianCities,
  normalizeCityName,
  type BrazilianCity,
} from "@/lib/storepromo-address";

export function BuyerCityField({
  city,
  autoComplete,
  onChange,
  onSelect,
}: {
  city: string;
  autoComplete: string;
  onChange: (value: string) => void;
  onSelect: (city: BrazilianCity) => void;
}) {
  const id = useId();
  const listId = id + "-suggestions";
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = normalizeCityName(city);
  const municipalities = useQuery({
    queryKey: ["storepromo", "municipalities"],
    queryFn: loadBrazilianCities,
    enabled: open && term.length >= 2,
    staleTime: Infinity,
  });
  const suggestions =
    term.length >= 2
      ? (municipalities.data ?? []).filter(({ search }) => search.startsWith(term)).slice(0, 7)
      : [];
  const expanded = open && suggestions.length > 0;

  useEffect(() => {
    if (expanded && active >= 0)
      document.getElementById(listId + "-" + active)?.scrollIntoView?.({ block: "nearest" });
  }, [active, expanded, listId]);

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function choose(suggestion: BrazilianCity) {
    onSelect(suggestion);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && expanded && suggestions[active]) {
      event.preventDefault();
      choose(suggestions[active]);
    } else if (suggestions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const down = event.key === "ArrowDown";
      setOpen(true);
      setActive((current) =>
        current < 0
          ? down
            ? 0
            : suggestions.length - 1
          : (current + (down ? 1 : -1) + suggestions.length) % suggestions.length,
      );
    }
  }

  return (
    <div className="sp-city-field">
      <label htmlFor={id}>Cidade</label>
      <input
        id={id}
        name="city"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && suggestions[active] ? listId + "-" + active : undefined}
        autoComplete={autoComplete}
        maxLength={100}
        required
        value={city}
        onChange={(event) => {
          onChange(event.currentTarget.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={close}
      />
      {expanded && (
        <ul id={listId} className="sp-city-options" role="listbox" aria-label="Sugestões de cidade">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.name + suggestion.state}
              id={listId + "-" + index}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(suggestion)}
            >
              <span>{suggestion.name}</span> <span>{suggestion.state}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
