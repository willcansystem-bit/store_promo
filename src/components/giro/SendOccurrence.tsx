import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { fetchChannels } from "@/lib/api";
import {
  OCCURRENCE_MEDIA_LIMIT,
  OCCURRENCE_MEDIA_TYPES,
  submitOccurrence,
} from "@/lib/occurrences";

export function SendOccurrence() {
  const cache = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const attempt = useRef<{ signature: string; file: File; id: string } | null>(null);
  const [error, setError] = useState("");
  const channels = useQuery({ queryKey: ["channels"], queryFn: fetchChannels });
  const send = useMutation({
    mutationFn: ({
      id,
      channel,
      title,
      body,
      file,
    }: {
      id: string;
      channel: string;
      title: string;
      body: string;
      file: File;
    }) => submitOccurrence(id, channel, title, body, file),
    onSuccess: () => {
      form.current?.reset();
      attempt.current = null;
      void cache.invalidateQueries({ queryKey: ["occurrence-summary"] });
      void cache.invalidateQueries({ queryKey: ["occurrence-queue"] });
      void cache.invalidateQueries({ queryKey: ["my-occurrences"] });
    },
  });

  return (
    <form
      ref={form}
      className="space-y-4 px-4 py-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (send.isPending) return;
        send.reset();
        setError("");
        const data = new FormData(event.currentTarget);
        const fileInput = event.currentTarget.elements.namedItem("media") as HTMLInputElement;
        const file = fileInput.files?.[0];
        const channel = String(data.get("channel")).trim();
        const title = String(data.get("title")).trim();
        const body = String(data.get("body")).trim();
        if (!channel || !title || !body) return setError("Preencha o canal, o título e a matéria.");
        if (
          !file ||
          !file.size ||
          !OCCURRENCE_MEDIA_TYPES.includes(file.type) ||
          file.size > OCCURRENCE_MEDIA_LIMIT
        ) {
          return setError(
            "Anexe uma foto JPEG, PNG ou WebP, ou um vídeo MP4 ou WebM de até 20 MB.",
          );
        }
        const signature = JSON.stringify([channel, title, body]);
        if (attempt.current?.signature !== signature || attempt.current.file !== file) {
          attempt.current = { signature, file, id: crypto.randomUUID() };
        }
        send.mutate({ id: attempt.current.id, channel, title, body, file });
      }}
    >
      <p className="text-sm text-muted-foreground">
        Envie seu relato com uma foto ou um vídeo. A equipe do canal vai analisar o material antes
        de decidir se ele será publicado.
      </p>
      <fieldset className="space-y-4" disabled={send.isPending}>
        <label className="block">
          Canal que vai receber
          <select
            name="channel"
            required
            defaultValue=""
            className="mt-1 w-full rounded-xl border bg-card p-3"
          >
            <option value="" disabled>
              Selecione o canal
            </option>
            {channels.data?.map((channel) => (
              <option key={channel.id} value={channel.id}>
                {channel.name}
              </option>
            ))}
          </select>
        </label>
        {channels.isPending && <p className="text-sm">Carregando canais…</p>}
        {channels.isError && (
          <Button type="button" variant="outline" onClick={() => channels.refetch()}>
            Tentar carregar canais
          </Button>
        )}
        {channels.isSuccess && !channels.data.length && <p>Nenhum canal ativo.</p>}
        <label className="block">
          Título
          <input
            required
            name="title"
            maxLength={160}
            className="mt-1 w-full rounded-xl border bg-card p-3"
          />
        </label>
        <label className="block">
          Matéria
          <textarea
            required
            name="body"
            maxLength={30000}
            rows={7}
            className="mt-1 w-full rounded-xl border bg-card p-3"
          />
        </label>
        <label className="block">
          Foto ou vídeo
          <input
            type="file"
            name="media"
            required
            accept={OCCURRENCE_MEDIA_TYPES.join(",")}
            className="mt-1 block w-full rounded-xl border bg-card p-3 text-sm file:mr-3 file:font-semibold file:text-primary"
          />
        </label>
        <p className="text-xs text-muted-foreground">JPEG, PNG, WebP, MP4 ou WebM. Até 20 MB.</p>
        {(error || send.isError) && (
          <p role="alert" className="text-sm text-destructive">
            {error ||
              (send.error as { message?: string } | null)?.message ||
              "Não foi possível enviar a ocorrência."}
          </p>
        )}
        <Button type="submit" disabled={send.isPending || !channels.data?.length}>
          {send.isPending ? "Enviando…" : "Enviar para avaliação"}
        </Button>
        {send.isSuccess && (
          <p role="status" className="text-sm">
            Ocorrência enviada para avaliação.
          </p>
        )}
      </fieldset>
    </form>
  );
}
