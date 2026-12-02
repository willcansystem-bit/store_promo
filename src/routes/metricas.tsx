import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { community } from "@/lib/community";
import { PageHeader, channelsQuery } from "@/components/giro/AppShell";
import { Access } from "@/components/giro/Access";
import { Button } from "@/components/ui/button";
import { downloadMetricsCsv, type Metrics, type MetricsOverview } from "@/lib/metrics-export";
import { AudienceTrend, ChannelGrowth } from "@/components/giro/MetricsCharts";

type Reader = {
  id: string;
  display_name: string | null;
  email: string;
  city: string | null;
  state: string | null;
  interests: string[];
  created_at: string;
  channels: string[];
  status: string;
};
export const Route = createFileRoute("/metricas")({
  component: () => (
    <>
      <PageHeader title="Métricas" />
      <Access role="admin">
        <MetricsPage />
      </Access>
    </>
  ),
});
function MetricsPage() {
  const [from, setFrom] = useState(() =>
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
  );
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState("");
  const [rank, setRank] = useState<"likes" | "comments" | "saves">("likes");
  const channels = useQuery(channelsQuery());
  const validPeriod = Boolean(from && to && from <= to);
  const filters = { p_from: from, p_to: to, p_channel: channel || null };
  const query = useQuery({
    queryKey: ["metrics", from, to, channel],
    enabled: validPeriod,
    queryFn: () => community<Metrics>("giro_metrics", filters),
  });
  const overviewQuery = useQuery({
    queryKey: ["metrics-overview", from, to, channel],
    enabled: validPeriod,
    queryFn: () => community<MetricsOverview>("giro_metrics_overview", filters),
    retry: false,
  });
  const data = query.data;
  const overview = overviewQuery.data;
  const orderedPosts = [...(overview?.posts ?? data?.posts ?? [])].sort(
    (left, right) => right[rank] - left[rank],
  );
  const rankedPosts = orderedPosts.filter((post) => post[rank] > 0);
  const canExport = Boolean(
    data && validPeriod && !query.isFetching && !overviewQuery.isFetching && !query.isError,
  );
  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-wrap gap-3 rounded-2xl border bg-card p-3">
        <label>
          De
          <input
            type="date"
            aria-label="Início do período"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="block rounded-xl border bg-card p-2"
          />
        </label>
        <label>
          Até
          <input
            type="date"
            aria-label="Fim do período"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="block rounded-xl border bg-card p-2"
          />
        </label>
        <label>
          Canal
          <select
            className="block max-w-48 rounded-xl border bg-card p-2"
            value={channel}
            onChange={(event) => setChannel(event.target.value)}
          >
            <option value="">Todos</option>
            {channels.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          className="self-end"
          disabled={!canExport}
          onClick={() => {
            if (!data || !canExport) return;
            const channelName = channel
              ? (channels.data?.find((item) => item.id === channel)?.name ??
                data.followers.find((item) => item.id === channel)?.name ??
                channel)
              : "Todos os canais";
            downloadMetricsCsv(
              {
                ...data,
                posts: orderedPosts,
                ...(overview ? { overview, active: overview.active } : {}),
              },
              { from, to, channel: channelName },
            );
          }}
        >
          <Download aria-hidden="true" />
          Exportar CSV
        </Button>
      </div>
      {from > to && <p role="alert">Escolha um período válido.</p>}
      {query.isFetching && <p>Carregando métricas…</p>}
      {query.isError && (
        <Button onClick={() => query.refetch()}>Não foi possível carregar. Tentar novamente</Button>
      )}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Stat
              label="Ativos no período"
              value={overview?.active ?? data.active}
              note={
                overview?.previous_active != null
                  ? `${signedNumber.format(overview.active - overview.previous_active)} ante o período anterior`
                  : undefined
              }
            />
            <Stat
              label="Recorrentes no período"
              value={overview?.returning ?? null}
              note="Abriram o app em pelo menos dois dias diferentes."
            />
            <Stat label="Novos cadastros" value={data.new_users} note="Todos os canais" />
            <Stat label="Publicações reais" value={overview?.published ?? null} />
          </div>
          {overview && <AudienceTrend overview={overview} filtered={Boolean(channel)} />}
          {overviewQuery.isError && (
            <p className="text-sm text-muted-foreground" role="status">
              {(overviewQuery.error as { code?: string }).code === "PGRST202"
                ? "A série de atividade e os indicadores editoriais ficam disponíveis após a atualização do Supabase."
                : "Não foi possível carregar os indicadores de atividade e conteúdo."}{" "}
              <button
                type="button"
                className="text-primary underline"
                onClick={() => overviewQuery.refetch()}
              >
                Tentar novamente
              </button>
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Atividade conta usuários autenticados em dias UTC. O filtro de canal considera seus
            seguidores atuais. Base cadastrada no app: {numberFormat.format(data.total)}.
          </p>
          {overview && <EditorialHealth overview={overview} />}
          <h2 className="text-lg font-bold">Seguidores e crescimento</h2>
          <p className="text-xs text-muted-foreground">
            Relações ativas e únicas por canal. A mesma pessoa pode seguir vários canais. Histórico
            coletado desde{" "}
            {data.history_since
              ? new Date(data.history_since).toLocaleDateString("pt-BR")
              : "a ativação da coleta"}
            ; o primeiro dia inclui a base existente, sem reconstruir o passado.
          </p>
          <ChannelGrowth followers={data.followers} />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th>Canal</th>
                  <th>Seguidores atuais</th>
                  <th>Variação no período</th>
                </tr>
              </thead>
              <tbody>
                {data.followers.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="py-3">{item.name}</td>
                    <td>{item.followers}</td>
                    <td>
                      {item.growth > 0 ? "+" : ""}
                      {item.growth}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary className="cursor-pointer font-semibold">
              Evolução diária dos seguidores
            </summary>
            {data.evolution.length ? (
              <ul className="space-y-2 py-3 text-sm">
                {data.evolution.map((item) => (
                  <li key={`${item.day}-${item.channel_id}`}>
                    {item.day} ·{" "}
                    {data.followers.find((row) => row.id === item.channel_id)?.name ?? "Canal"}:{" "}
                    {item.net_change > 0 ? "+" : ""}
                    {item.net_change}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Sem eventos no período.</p>
            )}
          </details>
          <h2 className="font-bold">Publicações com mais interações</h2>
          <select
            aria-label="Ordenar publicações"
            value={rank}
            onChange={(event) => setRank(event.target.value as typeof rank)}
            className="rounded-xl border bg-card p-2"
          >
            <option value="likes">Curtidas</option>
            <option value="comments">Comentários</option>
            <option value="saves">Salvamentos</option>
          </select>
          {rankedPosts.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma publicação com esta interação no período.
            </p>
          )}
          <ul>
            {rankedPosts.map((post) => (
              <li className="border-b py-3 text-sm" key={post.id}>
                <b>{post.title}</b>
                <p>
                  {post.likes} curtidas · {post.comments} comentários · {post.saves} salvamentos
                </p>
              </li>
            ))}
          </ul>
          <h2 className="font-bold">Distribuição atual dos usuários</h2>
          {(
            [
              ["Cidades", data.cities],
              ["Estados", data.states],
              ["Interesses informados", data.interests],
            ] as const
          ).map(([label, rows]) => (
            <details key={label}>
              <summary>{label}</summary>
              <ul className="space-y-1 py-2 text-sm">
                {rows.map((row) => (
                  <li key={row.label}>
                    {row.label}: {row.total}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </>
      )}
      <ReaderTable />
    </div>
  );
}
const numberFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const signedNumber = new Intl.NumberFormat("pt-BR", { signDisplay: "exceptZero" });

function EditorialHealth({ overview }: { overview: MetricsOverview }) {
  const { occurrences, interactions } = overview;
  const interactionsTotal = interactions.likes + interactions.comments + interactions.saves;
  return (
    <section className="space-y-3" aria-label="Saúde editorial">
      <h2 className="text-lg font-bold">Saúde editorial</h2>
      <div className="grid grid-cols-2 gap-3">
        <Stat
          label="Interações no período"
          value={interactionsTotal}
          note={`${numberFormat.format(interactions.likes)} curtidas · ${numberFormat.format(interactions.comments)} comentários · ${numberFormat.format(interactions.saves)} salvamentos`}
        />
        <Stat
          label="Ocorrências recebidas"
          value={occurrences.received}
          note={`${numberFormat.format(occurrences.reviewed)} avaliadas no período`}
        />
        <Stat
          label="Ocorrências pendentes agora"
          value={occurrences.pending}
          note={`${numberFormat.format(occurrences.overdue)} há mais de 24 h`}
        />
        <Stat
          label="Mediana até avaliação"
          value={occurrences.median_hours}
          unit="h"
          note="Considera as ocorrências avaliadas no período."
        />
      </div>
      <p className="text-xs text-muted-foreground">
        As interações são ações ainda registradas em publicações reais de canais ativos.
      </p>
    </section>
  );
}

function Stat({
  label,
  value,
  note,
  unit,
}: {
  label: string;
  value: number | null;
  note?: string | undefined;
  unit?: string;
}) {
  return (
    <div className="space-y-1 rounded-2xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <b className="text-2xl tabular-nums">
        {value === null ? "—" : numberFormat.format(value)}
        {unit && value !== null && <span className="ml-1 text-sm">{unit}</span>}
      </b>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
function ReaderTable() {
  const [filters, setFilters] = useState({ q: "", city: "", state: "", interest: "", channel: "" });
  const [offset, setOffset] = useState(0);
  const channels = useQuery(channelsQuery());
  const query = useQuery({
    queryKey: ["admin-users", filters, offset],
    queryFn: () => community<Reader[]>("giro_users", { p_filters: filters, p_offset: offset }),
  });
  return (
    <section className="space-y-4 border-t pt-5">
      <h2 className="text-lg font-bold">Usuários cadastrados</h2>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["q", "Nome ou e-mail"],
            ["city", "Cidade"],
            ["state", "Estado (UF)"],
            ["interest", "Interesse informado"],
          ] as const
        ).map(([key, label]) => (
          <input
            key={key}
            aria-label={label}
            placeholder={label}
            value={filters[key]}
            onChange={(event) => {
              setFilters({
                ...filters,
                [key]: key === "state" ? event.target.value.toUpperCase() : event.target.value,
              });
              setOffset(0);
            }}
            className="min-w-0 rounded-xl border bg-card p-2"
          />
        ))}
        <select
          aria-label="Filtrar por canal seguido"
          value={filters.channel}
          onChange={(event) => {
            setFilters({ ...filters, channel: event.target.value });
            setOffset(0);
          }}
          className="col-span-2 rounded-xl border bg-card p-2"
        >
          <option value="">Todos os canais</option>
          {channels.data?.map((channel) => (
            <option key={channel.id} value={channel.id}>
              {channel.name}
            </option>
          ))}
        </select>
      </div>
      {query.isFetching && <p>Carregando usuários…</p>}
      {query.isError && <Button onClick={() => query.refetch()}>Tentar novamente</Button>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              {[
                "Nome",
                "E-mail",
                "Cidade",
                "Estado",
                "Interesses",
                "Cadastro",
                "Canais seguidos",
                "Status",
              ].map((label) => (
                <th className="px-2 py-3" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {query.data?.map((reader) => (
              <tr key={reader.id} className="border-b">
                {[
                  reader.display_name,
                  reader.email,
                  reader.city,
                  reader.state,
                  reader.interests.join(", "),
                  new Date(reader.created_at).toLocaleDateString("pt-BR"),
                  reader.channels.join(", "),
                  reader.status,
                ].map((value, index) => (
                  <td key={index} className="min-w-28 px-2 py-3">
                    {value || "Não informado"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {query.data?.length === 0 && <p>Nenhum usuário encontrado.</p>}
      <div className="flex gap-3">
        <Button variant="outline" disabled={!offset} onClick={() => setOffset(offset - 30)}>
          Anterior
        </Button>
        <span className="self-center text-sm">Página {offset / 30 + 1}</span>
        <Button
          variant="outline"
          disabled={query.data?.length !== 30}
          onClick={() => setOffset(offset + 30)}
        >
          Próximos
        </Button>
      </div>
    </section>
  );
}
