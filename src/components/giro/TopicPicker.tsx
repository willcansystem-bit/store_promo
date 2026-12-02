import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { community } from "@/lib/community";
import { topicKey } from "@/lib/topics";

export function TopicPicker({
  label,
  selected,
  onChange,
  allowCreate = false,
}: {
  label: string;
  selected: string[];
  onChange: (tags: string[]) => void;
  allowCreate?: boolean;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const topics = useQuery({
    queryKey: ["topic-tags"],
    queryFn: () => community<string[]>("giro_topic_tags"),
  });
  const selectedKeys = new Set(selected.map(topicKey));
  const searchKey = topicKey(search);
  const available = (topics.data ?? []).filter((tag) => !selectedKeys.has(topicKey(tag)));
  const matches = available.filter((tag) => topicKey(tag).includes(searchKey));
  const exact = available.find((tag) => topicKey(tag) === searchKey);
  const canAdd = Boolean(searchKey) && !selectedKeys.has(searchKey) && selected.length < 30;
  const add = (tag: string) => {
    if (selected.length >= 30) return;
    onChange([...selected, tag]);
    setSearch("");
  };

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="font-medium">{label}</legend>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((tag) => (
            <button
              key={topicKey(tag)}
              type="button"
              aria-label={`Remover tag ${tag}`}
              onClick={() =>
                onChange(selected.filter((value) => topicKey(value) !== topicKey(tag)))
              }
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-sm text-primary"
            >
              {tag} <X className="size-3" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Buscar uma tag
        </label>
        <input
          id={id}
          value={search}
          maxLength={48}
          placeholder={allowCreate ? "Buscar ou criar uma tag" : "Buscar tags"}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (canAdd && (exact || allowCreate)) add(exact ?? search.trim());
          }}
          className="min-w-0 flex-1 rounded-xl border bg-card p-3"
        />
        {allowCreate && (
          <button
            type="button"
            disabled={!canAdd}
            onClick={() => add(exact ?? search.trim())}
            className="rounded-xl border px-3 text-sm font-medium disabled:opacity-50"
          >
            Adicionar
          </button>
        )}
      </div>
      {selected.length === 30 && (
        <p className="text-xs text-muted-foreground">Limite de 30 tags atingido.</p>
      )}
      {topics.isPending && <p className="text-sm text-muted-foreground">Carregando tags…</p>}
      {topics.isError && (
        <button type="button" className="text-sm text-primary" onClick={() => topics.refetch()}>
          Tentar carregar tags novamente
        </button>
      )}
      {matches.length > 0 && (
        <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto py-1">
          {matches.map((tag) => (
            <button
              type="button"
              key={topicKey(tag)}
              disabled={selected.length === 30}
              onClick={() => add(tag)}
              className="rounded-full border px-3 py-1 text-sm hover:border-primary disabled:opacity-50"
            >
              {tag}
            </button>
          ))}
        </div>
      )}
      {topics.isSuccess && matches.length === 0 && searchKey && (
        <p className="text-xs text-muted-foreground">Nenhuma sugestão para essa busca.</p>
      )}
    </fieldset>
  );
}
