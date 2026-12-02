import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { fetchChannels } from "@/lib/api";
import { community } from "@/lib/community";

export function OccurrenceReviewers() {
  const [channel, setChannel] = useState("");
  const channels = useQuery({ queryKey: ["channels"], queryFn: fetchChannels });
  return (
    <section className="space-y-4 p-4">
      <p className="text-sm text-muted-foreground">
        Designe quem pode avaliar e publicar ocorrências deste canal pelo nome de usuário do Giro+.
      </p>
      <label className="block">
        Canal
        <select
          value={channel}
          onChange={(event) => setChannel(event.target.value)}
          className="mt-1 w-full rounded-xl border bg-card p-3"
        >
          <option value="">Selecione o canal</option>
          {channels.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {channels.isError && (
        <Button variant="outline" onClick={() => channels.refetch()}>
          Tentar carregar canais
        </Button>
      )}
      {channel && <ReviewerList key={channel} channel={channel} />}
    </section>
  );
}

function ReviewerList({ channel }: { channel: string }) {
  const [username, setUsername] = useState("");
  const cache = useQueryClient();
  const reviewers = useQuery({
    queryKey: ["occurrence-reviewers", channel],
    queryFn: () =>
      community<{ id: string; username: string | null; name: string | null }[]>(
        "giro_occurrence_reviewers",
        { p_channel: channel },
      ),
  });
  const change = useMutation({
    mutationFn: (data: { p_username?: string; p_remove_user?: string }) =>
      community("giro_set_occurrence_reviewer", { p_channel: channel, ...data }),
    onSuccess: (_result, data) => {
      if (data.p_username) setUsername("");
      for (const key of [
        "occurrence-reviewers",
        "occurrence-summary",
        "occurrence-channels",
        "occurrence-queue",
      ]) {
        void cache.invalidateQueries({ queryKey: [key] });
      }
    },
  });

  return (
    <div className="space-y-3">
      {reviewers.isPending && <p>Carregando responsáveis…</p>}
      {reviewers.isError && <Button onClick={() => reviewers.refetch()}>Tentar novamente</Button>}
      {reviewers.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          O administrador geral está atendendo este canal.
        </p>
      )}
      {reviewers.data?.map((reviewer) => (
        <div
          key={reviewer.id}
          className="flex items-center justify-between gap-2 rounded-xl border p-3"
        >
          <span>
            {reviewer.username ? `@${reviewer.username}` : (reviewer.name ?? "Responsável")}
          </span>
          <Button
            variant="outline"
            disabled={change.isPending}
            onClick={() => change.mutate({ p_remove_user: reviewer.id })}
          >
            Remover
          </Button>
        </div>
      ))}
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!change.isPending && username.trim())
            change.mutate({ p_username: username.trim().replace(/^@/, "") });
        }}
      >
        <label className="block">
          Nome de usuário
          <input
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={31}
            className="mt-1 w-full rounded-xl border bg-card p-3"
          />
        </label>
        <Button type="submit" disabled={change.isPending}>
          Adicionar responsável
        </Button>
      </form>
      {change.isError && (
        <p role="alert" className="text-sm text-destructive">
          {(change.error as { message?: string }).message ??
            "Não foi possível atualizar os responsáveis."}
        </p>
      )}
    </div>
  );
}
