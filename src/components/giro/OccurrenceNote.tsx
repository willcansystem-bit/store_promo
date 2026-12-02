import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { community } from "@/lib/community";

export function OccurrenceNote({ id, note }: { id: string; note: string | null }) {
  const cache = useQueryClient();
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => community("giro_send_occurrence_note", { p_id: id, p_body: body.trim() }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["occurrence-queue"] });
      void cache.invalidateQueries({ queryKey: ["my-occurrences"] });
    },
  });
  if (note || send.isSuccess) {
    return (
      <section className="space-y-1 rounded-xl border border-primary/25 p-3">
        <h3 className="text-sm font-semibold">Nota enviada ao autor</h3>
        <p className="whitespace-pre-wrap break-words text-sm">{note ?? body.trim()}</p>
      </section>
    );
  }
  return (
    <form
      className="space-y-2 rounded-xl border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim() && !send.isPending) send.mutate();
      }}
    >
      <label className="block text-sm font-semibold">
        Nota privada ao autor
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Ex.: Obrigado por compartilhar essa ocorrência com o Giro+."
          maxLength={1000}
          rows={3}
          disabled={send.isPending}
          className="mt-1 w-full rounded-xl border bg-background p-2 font-normal"
        />
      </label>
      {send.isError && (
        <p className="text-sm text-destructive" role="alert">
          {(send.error as { message?: string }).message ?? "Não foi possível enviar a nota."}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={!body.trim() || send.isPending}>
        {send.isPending ? "Enviando…" : "Enviar nota privada"}
      </Button>
    </form>
  );
}
