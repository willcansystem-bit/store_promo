import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { fetchChannels } from "@/lib/api";
import { community } from "@/lib/community";
import { TopicPicker } from "./TopicPicker";

const fields = [
  { name: "title", label: "Título", maxLength: 160, rows: 1 },
  { name: "summary", label: "Resumo", maxLength: 320, rows: 3 },
  { name: "body", label: "Texto da notícia", maxLength: 30000, rows: 8 },
] as const;

export function PublishPost() {
  const form = useRef<HTMLFormElement>(null);
  const request = useRef<{ signature: string; id: string } | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [tagError, setTagError] = useState(false);
  const [published, setPublished] = useState<string | null>(null);
  const cache = useQueryClient();
  const channels = useQuery({ queryKey: ["channels"], queryFn: fetchChannels });
  const publish = useMutation({
    mutationFn: (data: {
      p_id: string;
      p_channel: string;
      p_title: string;
      p_summary: string;
      p_body: string;
      p_tags: string[];
    }) => community<string>("giro_publish_post", data),
    onSuccess: (slug) => {
      form.current?.reset();
      setTags([]);
      request.current = null;
      setPublished(slug);
      void cache.invalidateQueries({ queryKey: ["feed"] });
      void cache.invalidateQueries({ queryKey: ["feed-new"] });
      void cache.invalidateQueries({ queryKey: ["topic-tags"] });
    },
  });

  const error = publish.error as { message?: string } | null;
  return (
    <form
      ref={form}
      className="space-y-4 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (publish.isPending) return;
        if (!tags.length) {
          setTagError(true);
          return;
        }
        const formData = new FormData(event.currentTarget);
        const data = {
          p_channel: String(formData.get("channel")),
          p_title: String(formData.get("title")).trim(),
          p_summary: String(formData.get("summary")).trim(),
          p_body: String(formData.get("body")).trim(),
          p_tags: tags,
        };
        const signature = JSON.stringify(data);
        if (request.current?.signature !== signature) {
          request.current = { signature, id: crypto.randomUUID() };
        }
        setPublished(null);
        publish.mutate({ ...data, p_id: request.current.id });
      }}
    >
      <fieldset disabled={publish.isPending} className="space-y-4">
        <label className="block">
          Canal
          <select
            name="channel"
            required
            defaultValue=""
            className="mt-1 w-full rounded-xl border bg-card p-3"
          >
            <option value="" disabled>
              Selecione um canal
            </option>
            {channels.data?.map((channel) => (
              <option key={channel.id} value={channel.id}>
                {channel.name}
              </option>
            ))}
          </select>
        </label>
        {channels.isPending && <p>Carregando canais…</p>}
        {channels.isError && (
          <Button type="button" variant="outline" onClick={() => channels.refetch()}>
            Tentar carregar canais novamente
          </Button>
        )}
        {channels.isSuccess && !channels.data.length && <p>Nenhum canal ativo.</p>}
        {fields.map(({ name, label, maxLength, rows }) => (
          <label key={name} className="block">
            {label}
            {rows === 1 ? (
              <input
                name={name}
                required
                maxLength={maxLength}
                className="mt-1 w-full rounded-xl border bg-card p-3"
              />
            ) : (
              <textarea
                name={name}
                required
                maxLength={maxLength}
                rows={rows}
                className="mt-1 w-full rounded-xl border bg-card p-3"
              />
            )}
          </label>
        ))}
        <TopicPicker
          label="Tags da notícia (obrigatório)"
          selected={tags}
          onChange={(next) => {
            setTags(next);
            setTagError(false);
          }}
          allowCreate
        />
        {tagError && (
          <p role="alert" className="text-sm text-destructive">
            Adicione pelo menos uma tag para publicar.
          </p>
        )}
        {publish.isError && (
          <p role="alert" className="text-sm text-destructive">
            {error?.message ?? "Não foi possível publicar a notícia."}
          </p>
        )}
        <Button type="submit" disabled={!channels.data?.length}>
          {publish.isPending ? "Publicando…" : "Publicar notícia"}
        </Button>
      </fieldset>
      {published && (
        <p role="status">
          Notícia publicada.{" "}
          <Link
            to="/noticia/$slug"
            params={{ slug: published }}
            className="font-medium text-primary"
          >
            Abrir notícia
          </Link>
        </p>
      )}
    </form>
  );
}
