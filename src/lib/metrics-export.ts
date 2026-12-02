type Distribution = { label: string; total: number }[];
type MetricPost = { id: string; title: string; likes: number; comments: number; saves: number };
export type MetricsOverview = {
  grain: "day" | "week" | "month";
  activity_since: string | null;
  active: number;
  returning: number;
  previous_active: number | null;
  published: number;
  trend: { day: string; active: number | null; signups: number | null }[];
  posts: MetricPost[];
  interactions: { likes: number; comments: number; saves: number };
  occurrences: {
    received: number;
    reviewed: number;
    pending: number;
    overdue: number;
    median_hours: number | null;
  };
};
export type Metrics = {
  total: number;
  new_users: number;
  active: number;
  history_since: string | null;
  followers: { id: string; name: string; followers: number; growth: number }[];
  evolution: { day: string; channel_id: string; net_change: number }[];
  posts: MetricPost[];
  cities: Distribution;
  states: Distribution;
  interests: Distribution;
  overview?: MetricsOverview;
};

type Cell = string | number | null;
type MetricRow = [
  section: string,
  indicator: string,
  channel?: string,
  date?: string,
  total?: number | null,
  change?: number | null,
  likes?: number | null,
  comments?: number | null,
  saves?: number | null,
];

function csvCell(value: Cell) {
  if (value === null) return "";
  if (typeof value === "number") return String(value).replace(".", ",");
  // Quoting protects the CSV structure. The apostrophe also prevents spreadsheet formulas.
  const safe =
    /^[=+@-]/.test(value.trimStart()) || ["\t", "\r", "\n"].includes(value[0] ?? "")
      ? "'" + value
      : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function metricsCsv(data: Metrics, filters: { from: string; to: string; channel: string }) {
  const channelNames = new Map(data.followers.map(({ id, name }) => [id, name]));
  const rows: MetricRow[] = [
    ["Filtros", "Início do período", "", filters.from],
    ["Filtros", "Fim do período", "", filters.to],
    ["Filtros", "Canal selecionado", filters.channel],
    ["Usuários", "Usuários cadastrados (total geral)", "", "", data.total],
    ["Usuários", "Novos cadastros no período (geral)", "", "", data.new_users],
    ["Usuários", "Usuários ativos no período", "", "", data.active],
    ["Seguidores", "Início da coleta", "", data.history_since?.slice(0, 10) ?? ""],
  ];
  const overview = data.overview;
  if (overview) {
    const { occurrences, interactions } = overview;
    rows.push(
      ["Usuários", "Usuários recorrentes no período", "", "", overview.returning],
      ["Usuários", "Usuários ativos no período anterior", "", "", overview.previous_active],
      ["Conteúdo editorial", "Publicações no período", "", "", overview.published],
      [
        "Conteúdo editorial",
        "Interações em publicações reais",
        "",
        "",
        null,
        null,
        interactions.likes,
        interactions.comments,
        interactions.saves,
      ],
      ["Ocorrências", "Recebidas no período", "", "", occurrences.received],
      ["Ocorrências", "Avaliadas no período", "", "", occurrences.reviewed],
      ["Ocorrências", "Pendentes agora", "", "", occurrences.pending],
      ["Ocorrências", "Pendentes há mais de 24 h", "", "", occurrences.overdue],
      ["Ocorrências", "Mediana até avaliação (horas)", "", "", occurrences.median_hours],
    );
    for (const point of overview.trend) {
      rows.push([
        "Série temporal",
        `Usuários ativos (${overview.grain === "day" ? "dia" : overview.grain === "week" ? "semana" : "mês"})`,
        "",
        point.day,
        point.active,
      ]);
      if (point.signups !== null)
        rows.push(["Série temporal", "Novos cadastros", "", point.day, point.signups]);
    }
  }
  for (const item of data.followers) {
    rows.push([
      "Seguidores",
      "Seguidores atuais e variação no período",
      item.name,
      "",
      item.followers,
      item.growth,
    ]);
  }
  for (const item of data.evolution) {
    rows.push([
      "Seguidores",
      "Evolução diária",
      channelNames.get(item.channel_id) ?? item.channel_id,
      item.day,
      null,
      item.net_change,
    ]);
  }
  for (const post of data.posts) {
    rows.push([
      "Publicações",
      post.title,
      "",
      "",
      null,
      null,
      post.likes,
      post.comments,
      post.saves,
    ]);
  }
  for (const [section, distribution] of [
    ["Cidades", data.cities],
    ["Estados", data.states],
    ["Interesses informados", data.interests],
  ] as const) {
    for (const { label, total } of distribution) rows.push([section, label, "", "", total]);
  }

  const header = [
    "Seção",
    "Indicador",
    "Canal",
    "Data",
    "Total",
    "Variação",
    "Curtidas",
    "Comentários",
    "Salvamentos",
  ];
  return (
    "\uFEFF" +
    [
      header.map(csvCell).join(";"),
      ...rows.map((row) => header.map((_, index) => csvCell(row[index] ?? null)).join(";")),
    ].join("\r\n") +
    "\r\n"
  );
}

export function downloadMetricsCsv(
  data: Metrics,
  filters: { from: string; to: string; channel: string },
) {
  const url = URL.createObjectURL(
    new Blob([metricsCsv(data, filters)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `giro-metricas-${filters.from}-a-${filters.to}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
