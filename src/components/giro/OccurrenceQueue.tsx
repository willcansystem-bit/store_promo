import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { community } from "@/lib/community";
import { fullDate } from "@/lib/api";
import { occurrenceStatus, type Occurrence } from "@/lib/occurrences";
import { OccurrenceNote } from "./OccurrenceNote";
import { OccurrenceMedia } from "./OccurrenceMedia";
import { TopicPicker } from "./TopicPicker";

const PAGE_SIZE = 20;

export function OccurrenceQueue({ feedback }: { feedback: boolean }) {
  const [reviewed, setReviewed] = useState(false);
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ slug: string | null } | null>(null);
  const cache = useQueryClient();
  const queue = useQuery({
    queryKey: ["occurrence-queue", feedback, reviewed, offset],
    queryFn: () =>
      feedback
        ? community<Occurrence[]>("giro_occurrence_review_list", {
            p_offset: offset,
            p_reviewed: reviewed,
          })
        : community<Occurrence[]>("giro_occurrence_queue", { p_offset: offset }),
    refetchInterval: 30_000,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => community("giro_mark_occurrence_read", { p_id: id }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["occurrence-summary"] });
      void cache.invalidateQueries({ queryKey: ["occurrence-queue"] });
    },
  });

  return (
    <section className="space-y-3 p-4" aria-label="Fila de ocorrências">
      {feedback && (
        <div className="flex flex-wrap gap-2">
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              variant={reviewed === value ? "default" : "outline"}
              aria-pressed={reviewed === value}
              onClick={() => {
                setEditing(null);
                setOffset(0);
                setReviewed(value);
              }}
            >
              {value ? "Avaliadas" : "Pendentes"}
            </Button>
          ))}
        </div>
      )}
      {markRead.isError && (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível registrar a leitura.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => markRead.mutate(markRead.variables)}
          >
            Tentar novamente
          </button>
        </p>
      )}
      {decision && (
        <p role="status">
          {decision.slug ? (
            <>
              Notícia publicada.{" "}
              <Link to="/noticia/$slug" params={{ slug: decision.slug }} className="text-primary">
                Abrir notícia
              </Link>
            </>
          ) : (
            "Ocorrência recusada."
          )}
        </p>
      )}
      {queue.isPending && <p>Carregando ocorrências…</p>}
      {queue.isError && (
        <Button onClick={() => queue.refetch()}>Tentar carregar ocorrências</Button>
      )}
      {queue.data?.length === 0 && (
        <p>
          {reviewed
            ? "Nenhuma ocorrência avaliada nesta página."
            : "Nenhuma ocorrência pendente nesta página."}
        </p>
      )}
      {queue.data?.slice(0, PAGE_SIZE).map((item) => (
        <article key={item.id} className="space-y-2 rounded-2xl border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words font-bold">{item.title}</h2>
            {item.unread && (
              <span className="rounded-full bg-urgent px-2 py-1 text-xs font-semibold text-primary-foreground">
                Nova
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {item.channel_name} · {fullDate(item.submitted_at)}
            {item.status && reviewed && ` · ${occurrenceStatus[item.status]}`}
          </p>
          {feedback && (
            <p className="break-words text-sm">
              Enviada por{" "}
              {item.sender_name || (item.has_sender ? "Leitor do Giro+" : "Conta indisponível")}
              {item.sender_username && (
                <span className="text-muted-foreground"> (@{item.sender_username})</span>
              )}
            </p>
          )}
          {editing === item.id ? (
            <>
              {item.has_sender && <OccurrenceNote id={item.id} note={item.note ?? null} />}
              {reviewed ? (
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  Fechar
                </Button>
              ) : (
                <ReviewOccurrence
                  item={item}
                  onClose={() => setEditing(null)}
                  onDecision={(slug) => {
                    setEditing(null);
                    setDecision({ slug });
                  }}
                />
              )}
            </>
          ) : (
            <Button
              variant="outline"
              onClick={() => {
                setEditing(item.id);
                if (item.unread) markRead.mutate(item.id);
              }}
            >
              {reviewed ? "Ver retorno ao autor" : "Revisar ocorrência"}
            </Button>
          )}
        </article>
      ))}
      {(offset > 0 || !!queue.data?.[PAGE_SIZE]) && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!offset}
            onClick={() => setOffset(offset - PAGE_SIZE)}
          >
            Anterior
          </Button>
          <Button
            variant="outline"
            disabled={!queue.data?.[PAGE_SIZE]}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            Próxima
          </Button>
        </div>
      )}
    </section>
  );
}

function ReviewOccurrence({
  item,
  onClose,
  onDecision,
}: {
  item: Occurrence;
  onClose: () => void;
  onDecision: (slug: string | null) => void;
}) {
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [confirmReject, setConfirmReject] = useState(false);
  const cache = useQueryClient();
  const channels = useQuery({
    queryKey: ["occurrence-channels"],
    queryFn: () => community<{ id: string; name: string }[]>("giro_occurrence_channels"),
  });
  const review = useMutation({
    mutationFn: (data: {
      p_publish: boolean;
      p_channel?: string;
      p_title?: string;
      p_summary?: string;
      p_body?: string;
      p_tags?: string[];
      p_urgent?: boolean;
    }) => community<string | null>("giro_review_occurrence", { p_id: item.id, ...data }),
    onSuccess: (slug) => {
      onDecision(slug);
      for (const key of [
        "occurrence-summary",
        "occurrence-queue",
        "my-occurrences",
        "feed",
        "feed-new",
        "topic-tags",
      ]) {
        void cache.invalidateQueries({ queryKey: [key] });
      }
    },
  });

  return (
    <form
      className="space-y-4 pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (review.isPending || confirmReject) return;
        if (!tags.length) return setError("Adicione pelo menos uma tag para publicar.");
        const data = new FormData(event.currentTarget);
        setError("");
        review.mutate({
          p_publish: true,
          p_channel: String(data.get("channel")),
          p_title: String(data.get("title")),
          p_summary: String(data.get("summary")),
          p_body: String(data.get("body")),
          p_tags: tags,
          p_urgent: data.get("urgent") === "on",
        });
      }}
    >
      <OccurrenceMedia path={item.media_path} alt={item.title} />
      <fieldset disabled={review.isPending} className="space-y-3">
        {channels.isPending ? (
          <p>Carregando canais de destino…</p>
        ) : channels.isError ? (
          <Button type="button" variant="outline" onClick={() => channels.refetch()}>
            Tentar carregar destinos
          </Button>
        ) : (
          <label className="block">
            Canal de publicação
            <select
              name="channel"
              required
              defaultValue={
                channels.data.some((channel) => channel.id === item.channel_id)
                  ? item.channel_id
                  : ""
              }
              className="mt-1 w-full rounded-xl border bg-background p-3"
            >
              <option value="" disabled>
                Selecione o destino
              </option>
              {channels.data.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          Título
          <input
            name="title"
            required
            defaultValue={item.title}
            maxLength={160}
            className="mt-1 w-full rounded-xl border bg-background p-3"
          />
        </label>
        <label className="block">
          Resumo
          <textarea
            name="summary"
            required
            defaultValue={item.body.slice(0, 280).trim()}
            maxLength={320}
            rows={3}
            className="mt-1 w-full rounded-xl border bg-background p-3"
          />
        </label>
        <label className="block">
          Matéria
          <textarea
            name="body"
            required
            defaultValue={item.body}
            maxLength={30000}
            rows={7}
            className="mt-1 w-full rounded-xl border bg-background p-3"
          />
        </label>
        <TopicPicker
          label="Tags da notícia"
          selected={tags}
          allowCreate
          onChange={(value) => {
            setTags(value);
            setError("");
          }}
        />
        <label className="flex items-center gap-2">
          <input name="urgent" type="checkbox" defaultChecked />
          Destacar como urgente
        </label>
        {(error || review.isError) && (
          <p role="alert" className="text-sm text-destructive">
            {error ||
              (review.error as { message?: string } | null)?.message ||
              "Não foi possível salvar a decisão."}
          </p>
        )}
        {confirmReject ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={() => review.mutate({ p_publish: false })}
            >
              Confirmar recusa
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirmReject(false)}>
              Voltar à revisão
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!channels.data?.length}>
              Aprovar e publicar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError("");
                review.reset();
                setConfirmReject(true);
              }}
            >
              Recusar
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              Fechar
            </Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
