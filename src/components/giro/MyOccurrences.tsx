import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { fullDate } from "@/lib/api";
import { community } from "@/lib/community";
import { occurrenceStatus, type OccurrenceStatus } from "@/lib/occurrences";

const PAGE_SIZE = 20;

export function MyOccurrences() {
  const { user } = useAuth();
  const [offset, setOffset] = useState(0);
  const list = useQuery({
    queryKey: ["my-occurrences", user?.id, offset],
    queryFn: () =>
      community<
        {
          id: string;
          title: string;
          channel_name: string;
          status: OccurrenceStatus;
          submitted_at: string;
          note: string | null;
          note_sent_at: string | null;
        }[]
      >("giro_my_occurrences", { p_offset: offset }),
    refetchInterval: 30_000,
  });
  return (
    <section className="space-y-3 p-4" aria-label="Meus envios de ocorrências">
      {list.isPending && <p>Carregando seus envios…</p>}
      {list.isError && <Button onClick={() => list.refetch()}>Tentar carregar envios</Button>}
      {list.data?.length === 0 && <p>Nenhum envio nesta página.</p>}
      {list.data?.slice(0, PAGE_SIZE).map((item) => (
        <article key={item.id} className="space-y-2 rounded-2xl border bg-card p-4">
          <h2 className="break-words font-bold">{item.title}</h2>
          <p className="text-sm text-muted-foreground">
            {item.channel_name} · {fullDate(item.submitted_at)} · {occurrenceStatus[item.status]}
          </p>
          {item.note && (
            <section className="space-y-1 rounded-xl border border-primary/25 p-3">
              <h3 className="text-sm font-semibold">Nota da equipe do Giro+</h3>
              <p className="whitespace-pre-wrap break-words text-sm">{item.note}</p>
              {item.note_sent_at && (
                <p className="text-xs text-muted-foreground">{fullDate(item.note_sent_at)}</p>
              )}
            </section>
          )}
        </article>
      ))}
      {(offset > 0 || list.data?.[PAGE_SIZE]) && (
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
            disabled={!list.data?.[PAGE_SIZE]}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            Próxima
          </Button>
        </div>
      )}
    </section>
  );
}
